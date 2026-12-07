// Last updated: 2026-12-07 14:05 — Live Chat kit: the visitor chat (AI answers, or fixed answers from the owner's training), leads, unanswered questions.
import type { Chat, ChatTurn, Settings, Unanswered } from "../shared/types";
import { aiStatus, explain, runText, type Msg } from "./ai";
import { upcomingEvents } from "./booking";
import { sendMail } from "./mail";
import { nowLine, systemPrompt } from "./prompt";
import { getKnowledge } from "./scan";
import { getSettings } from "./settings";
import { store, update } from "./store";
import { ipOf } from "./limit";

export const LIMITS = { message: 800, visitorTurns: 40, history: 16 };
const NDJSON = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" };

export const validId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const now = () => new Date().toISOString();

export const getChat = (id: string) => store.get<Chat>("chats", id).catch(() => null);

function newChat(id: string, s: Settings, req: Request, page: string): Chat {
  const at = now();
  return {
    id,
    createdAt: at,
    updatedAt: at,
    page: page.startsWith("/") || /^https?:\/\//.test(page) ? page.slice(0, 300) : undefined,
    ip: ipOf(req),
    country: (req.headers.get("cf-ipcountry") ?? req.headers.get("x-vercel-ip-country") ?? "").slice(0, 8) || undefined,
    turns: [{ from: "ai", text: s.brand.greeting, at }],
  };
}

/** Adds turns to a chat (creating it), with no other change to it in between. */
function addTurns(id: string, s: Settings, req: Request, page: string, turns: ChatTurn[], more: (c: Chat) => void = () => {}): Promise<Chat> {
  return update<Chat>("chats", id, (c) => {
    const chat = c ?? newChat(id, s, req, page);
    chat.turns.push(...turns);
    chat.updatedAt = now();
    more(chat);
    return chat;
  });
}

/* ---------- the action tags the AI adds: [[meeting]] [[event]] [[person]] [[unknown]] ---------- */

const TAG = /\[\[\s*(meeting|event|person|unknown)\s*\]\]/gi;

/** What the visitor may see so far: tags removed, and a tag still being written at the very end held back. */
export function visible(acc: string): string {
  return acc.replace(TAG, "").replace(/\[\[?[a-z]*\]?$/i, "").replace(/[ \t]+\n/g, "\n").trimEnd();
}

function actionsOf(acc: string): string[] {
  return [...new Set([...acc.matchAll(TAG)].map((m) => m[1].toLowerCase()))];
}

/** Keeps only the buttons this business offers. */
async function usable(s: Settings, actions: string[]): Promise<string[]> {
  const events = s.booking.events.on && (await upcomingEvents()).length > 0;
  const out = actions.filter((a) => (a === "meeting" ? s.booking.meetings.mode !== "off" : a === "event" ? events : a === "person"));
  if (actions.includes("unknown") && !out.includes("person")) out.push("person");
  return out;
}

/* ---------- fixed answers (no AI, or the AI is off for now) ---------- */

const STOP = new Set("the a an and or to of in on for is are do does did you your we our us i my me it its at with can could would should will what when where how which who whom why be been have has had this that these those there their they them please about from any some get got just like want need know tell there's what's i'm im hi hello hey thanks thank yes no not ok okay".split(" "));
const words = (t: string) =>
  new Set(
    t
      .toLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}/gu, "") // café → cafe
      .replace(/(\p{L})[-'’](\p{L})/gu, "$1$2") // wi-fi → wifi, don't → dont
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)),
  );
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;

export function fixedAnswer(s: Settings, text: string, eventsOn: boolean): { text: string; actions: string[]; unknown: boolean } {
  const asked = words(text);
  const actions: string[] = [];
  const lower = text.toLowerCase();
  if (s.booking.meetings.mode !== "off" && /\b(book|booking|reserv|appointment|meet|meeting|schedule|available|availability)/.test(lower)) actions.push("meeting");
  if (eventsOn && /\b(event|events|class|classes|workshop|tasting|course|session)/.test(lower)) actions.push("event");
  if (/\b(person|human|someone|staff|owner|manager|call me|contact|complain|complaint|refund)/.test(lower)) actions.push("person");

  let best: { score: number; a: string } | null = null;
  for (const qa of s.training.qa) {
    const q = words(qa.q);
    const n = shared(asked, q);
    const score = n / Math.max(1, Math.min(asked.size, q.size));
    if (n >= 1 && score >= 0.5 && (!best || score > best.score)) best = { score, a: qa.a };
  }
  if (best) return { text: best.a, actions, unknown: false };

  let fact: { n: number; line: string } | null = null;
  for (const line of s.training.facts.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const n = shared(asked, words(line));
    if (n >= 2 && (!fact || n > fact.n)) fact = { n, line };
  }
  if (fact) return { text: fact.line, actions, unknown: false };

  if (actions.length) {
    const say = actions[0] === "meeting" ? `Sure, you can book a ${s.booking.meetings.title.toLowerCase()} right here.` : actions[0] === "event" ? "Here are the upcoming events." : "Of course. Leave a message and the team will reply by email.";
    return { text: say, actions, unknown: false };
  }
  return { text: "I'm not sure about that one. Leave a message and the team will get back to you by email.", actions: ["person"], unknown: true };
}

/* ---------- questions the chat couldn't answer (shown in Admin → Training) ---------- */

const norm = (q: string) => q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

async function noteUnanswered(q: string, chat: string): Promise<void> {
  await update<Unanswered[]>("training", "unanswered", (list) => {
    const l = list ?? [];
    if (l.some((x) => norm(x.q) === norm(q))) return l;
    return [{ q: q.slice(0, 300), at: now(), chat }, ...l].slice(0, 50);
  }).catch(() => {});
}

export const getUnanswered = async () => (await store.get<Unanswered[]>("training", "unanswered").catch(() => null)) ?? [];
export const dismissUnanswered = (q: string) => update<Unanswered[]>("training", "unanswered", (l) => (l ?? []).filter((x) => norm(x.q) !== norm(q)));

/* ---------- POST /chat: one visitor message ---------- */

export async function chatMessage(req: Request, body: Record<string, unknown>): Promise<Response> {
  const id = body.session;
  const text = str(body.text, LIMITS.message);
  if (!validId(id) || !text) return Response.json({ error: "bad_request" }, { status: 400 });
  const s = await getSettings();
  const page = str(body.page, 300);
  const before = await getChat(id);
  if ((before?.turns.filter((t) => t.from === "me").length ?? 0) >= LIMITS.visitorTurns) {
    return Response.json({ message: "We've covered a lot here! For anything else, leave a message for the team." , actions: ["person"] }, { status: 429 });
  }
  const chat = await addTurns(id, s, req, page, [{ from: "me", text, at: now() }]);
  const status = await aiStatus();
  const eventsList = s.booking.events.on ? await upcomingEvents() : [];

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: Record<string, unknown>) => {
        try {
          controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
        } catch {} // the visitor closed the window
      };
      const finish = async (reply: string, actions: string[], live: boolean, unknown: boolean, usd = 0) => {
        await addTurns(id, s, req, page, [{ from: "ai", text: reply, at: now(), ...(actions.length ? { actions } : {}) }], (c) => {
          if (usd) c.usd = Math.round(((c.usd ?? 0) + usd) * 1e6) / 1e6;
          if (unknown) c.unknown = (c.unknown ?? 0) + 1;
        }).catch((e) => console.error("[livechat] chat not saved", e));
        if (unknown) await noteUnanswered(text, id);
        send({ t: "end", text: reply, actions, live });
      };
      try {
        if (status !== "live") {
          const f = fixedAnswer(s, text, eventsList.length > 0);
          send({ t: "text", v: f.text });
          await finish(f.text, await usable(s, f.actions), false, f.unknown);
          return;
        }
        // The conversation so far (it must start with the visitor; the greeting is left out).
        const turns = chat.turns.slice(-LIMITS.history);
        const first = turns.findIndex((t) => t.from === "me");
        const messages: Msg[] = turns.slice(Math.max(0, first)).map((t) => ({ role: t.from === "me" ? "user" : "assistant", content: t.text }));
        const k = await getKnowledge();
        let acc = "";
        let shown = "";
        try {
          const r = await runText(
            { system: systemPrompt(s, k, eventsList.map((e) => ({ title: e.title, start: e.start, left: e.left, price: e.price }))), extra: nowLine(s), messages, maxTokens: 1500 },
            (d) => {
              acc += d;
              const v = visible(acc);
              if (v !== shown) {
                shown = v;
                send({ t: "text", v });
              }
            },
            req.signal,
          );
          if (r.refused || !visible(r.text)) {
            const f = fixedAnswer(s, text, eventsList.length > 0);
            send({ t: "text", v: f.text });
            return void (await finish(f.text, await usable(s, f.actions), false, f.unknown, r.usd));
          }
          const actions = actionsOf(r.text);
          const reply = visible(r.text).trim();
          send({ t: "text", v: reply });
          await finish(reply, await usable(s, actions), true, actions.includes("unknown"), r.usd);
        } catch (err) {
          if (req.signal.aborted) return;
          console.error(`[livechat] AI reply failed: ${explain(err)}`);
          const f = fixedAnswer(s, text, eventsList.length > 0);
          send({ t: "text", v: f.text });
          await finish(f.text, await usable(s, f.actions), false, f.unknown);
        }
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, { headers: NDJSON });
}

/* ---------- POST /lead: "Talk to a person" (the owner is emailed) ---------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function contactOf(body: Record<string, unknown>, askPhone: boolean): { name: string; email: string; phone?: string } | string {
  const name = str(body.name, 100).replace(/\s+/g, " ");
  const email = str(body.email, 200);
  const phone = str(body.phone, 40);
  if (!name) return "Please add your name.";
  if (!EMAIL.test(email)) return "Please check your email address.";
  if (phone && ((phone.match(/\d/g)?.length ?? 0) < 6 || !/^[\d\s()+.\-]+$/.test(phone))) return "Please check your phone number.";
  if (askPhone && !phone) return "Please add your phone number.";
  return { name, email, ...(phone ? { phone } : {}) };
}

export async function saveLead(req: Request, body: Record<string, unknown>): Promise<Response> {
  const id = body.session;
  if (!validId(id)) return Response.json({ error: "bad_request" }, { status: 400 });
  const s = await getSettings();
  const who = contactOf(body, false);
  if (typeof who === "string") return Response.json({ ok: false, message: who }, { status: 400 });
  const message = str(body.message, 1500);
  const first = who.name.split(" ")[0];
  const thanks = `Thanks, ${first}! Your message is with the team${s.brand.business ? ` at ${s.brand.business}` : ""}. They'll reply to ${who.email}.`;
  const chat = await addTurns(id, s, req, str(body.page, 300), [{ from: "ai", text: thanks, at: now() }], (c) => {
    c.lead = { ...who, ...(message ? { message } : {}), at: now() };
    c.handoff = true;
  });
  if (s.booking.leads.notify) {
    const transcript = chat.turns.slice(-24).map((t) => `${t.from === "me" ? who.name : s.brand.assistant}: ${t.text}`).join("\n");
    const r = await sendMail({
      to: s.booking.leads.notify,
      replyTo: who.email,
      subject: `Website chat: message from ${who.name}`,
      text: [`${who.name} asked for a person in the website chat.`, "", `Email: ${who.email}`, ...(who.phone ? [`Phone: ${who.phone}`] : []), ...(message ? ["", "Message:", message] : []), "", "The chat:", transcript, "", "Reply to this email to answer them."].join("\n"),
    });
    if (!r.ok) console.error(`[livechat] lead email not sent: ${r.error}`);
  }
  return Response.json({ ok: true, text: thanks });
}

/* ---------- Admin → Training: questions the AI thinks customers will ask that the site doesn't answer ---------- */

const GENERIC = [
  "Is there parking nearby?",
  "Do you have free Wi-Fi?",
  "Are you open on public holidays?",
  "Do you have vegan or gluten-free options?",
  "Can I bring my dog?",
  "Is it wheelchair accessible?",
  "Do you sell gift cards?",
  "Can I book the place for a private event?",
  "Which payment methods do you accept?",
  "Do you deliver, or do takeaway?",
];

export async function suggestQuestions(): Promise<{ questions: string[]; ai: boolean; message?: string }> {
  const s = await getSettings();
  const have = new Set(s.training.qa.map((q) => norm(q.q)));
  const fresh = (list: string[]) => [...new Set(list)].filter((q) => !have.has(norm(q))).slice(0, 10);
  if ((await aiStatus()) !== "live") return { questions: fresh(GENERIC), ai: false, message: "The AI is off, so these are common questions for small businesses." };
  const k = await getKnowledge();
  const system = [
    systemPrompt(s, k, []),
    "",
    "# Your task now",
    "You are helping the owner prepare the chat, not chatting with a visitor. List the 8 questions customers of this business are most likely to ask that the information above does NOT answer (or answers only vaguely). Practical questions a real customer would type. One question per line, nothing else: no numbering, no introduction.",
  ].join("\n");
  try {
    const r = await runText({ system, messages: [{ role: "user", content: "Write the 8 questions now." }], maxTokens: 2000 }, () => {});
    const questions = r.text
      .split("\n")
      .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter((l) => l.length > 8 && l.length < 200 && l.endsWith("?"));
    return { questions: fresh(questions), ai: true };
  } catch (err) {
    return { questions: fresh(GENERIC), ai: false, message: `The AI couldn't be reached (${explain(err)}), so these are common questions.` };
  }
}
