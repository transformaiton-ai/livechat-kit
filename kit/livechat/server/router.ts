// Last updated: 2026-12-09 13:24 — Live Chat kit: every /api/livechat/... request (the widget's and the admin's) comes through here.
import { livechatConfig } from "../config";
import { SECRET_NAMES, SECTIONS, type Booking, type Chat, type PublicConfig, type Section, type SecretName } from "../shared/types";
import { STATUS_TEXT, aiStatus, testAi, usageNow } from "./ai";
import { checkPassword, isAdmin, sameOrigin, sessionCookie, setupIssues, signOutCookie } from "./auth";
import { BookingError, allBookings, book, cancelBooking, meetingSlots, upcomingEvents, whenText } from "./booking";
import { chatMessage, contactOf, dismissUnanswered, getChat, getUnanswered, saveLead, suggestQuestions, validId } from "./chat";
import { limited } from "./limit";
import { mailReady, sendMail } from "./mail";
import { getKnowledge, scanSite } from "./scan";
import { SecretError, canSaveSecrets, removeSecret, saveSecret, secretsView } from "./secrets";
import { SettingsError, getSettings, saveSection } from "./settings";
import { store, storeMode, update } from "./store";
import { safeTz } from "./tz";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" }; // hosting caches (e.g. SiteGround) must never keep these answers

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(data, { status, headers: { ...NO_STORE, ...headers } });

const subPath = (req: Request) => new URL(req.url).pathname.replace(/^.*?\/api\/livechat\/?/, "").replace(/\/+$/, "");

/* ---------- which websites may use the chat (CORS) ---------- */

async function allowedOrigin(req: Request): Promise<string | null | false> {
  const origin = req.headers.get("origin");
  if (!origin) return null; // same website (or not a browser)
  if (sameOrigin(req)) return origin;
  let host = "";
  try {
    host = new URL(origin).hostname;
  } catch {
    return false;
  }
  if (process.env.NODE_ENV !== "production" && (host === "localhost" || host === "127.0.0.1")) return origin;
  const list = (await getSettings()).install.origins.split("\n").filter(Boolean);
  return list.includes(origin) ? origin : false;
}

const cors = (origin: string | null): Record<string, string> => (origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {});

async function body(req: Request): Promise<Record<string, unknown>> {
  const b = (await req.json().catch(() => null)) as unknown;
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}

const PUBLIC_GET = new Set(["config", "session", "slots", "events"]);
const PUBLIC_POST = new Set(["chat", "lead", "book", "cancel"]);

export async function OPTIONS(req: Request): Promise<Response> {
  const o = await allowedOrigin(req);
  if (o === false) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: { ...cors(o), "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
}

export async function GET(req: Request): Promise<Response> {
  return handle(req, "GET");
}

export async function POST(req: Request): Promise<Response> {
  return handle(req, "POST");
}

async function handle(req: Request, method: "GET" | "POST"): Promise<Response> {
  const path = subPath(req);
  try {
    if ((method === "GET" && PUBLIC_GET.has(path)) || (method === "POST" && PUBLIC_POST.has(path))) {
      const o = await allowedOrigin(req);
      if (o === false) return json({ error: "This website isn't allowed to show the chat. Add it in Admin → Live Chat → Install." }, 403);
      const res = method === "GET" ? await publicGet(req, path) : await publicPost(req, path);
      for (const [k, v] of Object.entries({ ...cors(o), ...NO_STORE })) res.headers.set(k, v);
      return res;
    }
    if (path.startsWith("admin/")) return await admin(req, method, path.slice(6));
    return json({ error: "not_found" }, 404);
  } catch (err) {
    if (err instanceof SettingsError || err instanceof SecretError || err instanceof BookingError) {
      return json({ ok: false, message: err.message, taken: err instanceof BookingError ? err.taken : undefined }, err instanceof BookingError && err.taken ? 409 : 400);
    }
    console.error(`[livechat] ${method} /${path} failed`, err);
    return json({ ok: false, message: "Something went wrong on the server. Please try again." }, 500);
  }
}

/* ---------- the widget ---------- */

async function publicConfig(): Promise<PublicConfig> {
  const s = await getSettings();
  const m = s.booking.meetings;
  const events = s.booking.events.on && (await upcomingEvents()).length > 0;
  const hide = s.install.hideOn.split("\n").filter(Boolean);
  if (!hide.some((h) => livechatConfig.adminPath.startsWith(h.replace(/\*$/, "")))) hide.push(`${livechatConfig.adminPath}*`);
  return {
    brand: s.brand,
    buttons: s.rules.buttons.filter((b) => (b.action === "meeting" ? m.mode !== "off" : b.action === "event" ? events : true)),
    live: (await aiStatus()) === "live",
    meetings: { mode: m.mode, title: m.title, minutes: m.minutes, where: m.where, link: m.mode === "link" ? m.link : "" },
    events,
    askPhone: s.booking.leads.askPhone,
    hideOn: hide,
  };
}

const bookingView = (b: Booking, tzLabel: string) => ({ id: b.id, type: b.type, title: b.title, start: b.start, when: tzLabel, seats: b.seats, status: b.status });

async function publicGet(req: Request, path: string): Promise<Response> {
  const url = new URL(req.url);
  if (path === "config") return json(await publicConfig());
  if (path === "session") {
    const id = url.searchParams.get("id");
    if (!validId(id)) return json({ chat: null });
    const c = await getChat(id);
    if (!c) return json({ chat: null });
    const s = await getSettings();
    const mine = (await allBookings()).filter((b) => b.chat === id && b.status === "booked" && Date.parse(b.end) > Date.now());
    return json({ chat: { turns: c.turns.slice(-40).map(({ from, text, actions }) => ({ from, text, actions })), lead: c.lead ? { name: c.lead.name, email: c.lead.email, phone: c.lead.phone ?? "" } : null, bookings: mine.map((b) => bookingView(b, whenText(s, b))) } });
  }
  if (path === "slots") {
    if (limited(req, "slots", 60)) return json({ error: "slow_down" }, 429);
    return json({ days: await meetingSlots(), timeZone: safeTz(url.searchParams.get("tz"), (await getSettings()).booking.timeZone) });
  }
  if (path === "events") {
    const list = await upcomingEvents();
    return json({ events: list.map((e) => ({ id: e.id, title: e.title, start: e.start, minutes: e.minutes, price: e.price, about: e.about, left: e.left })) });
  }
  return json({ error: "not_found" }, 404);
}

async function publicPost(req: Request, path: string): Promise<Response> {
  const b = await body(req);
  if (path === "chat") {
    if (limited(req, "chat", 40)) return json({ message: "That's a lot of messages in a short time. Give me a minute and try again." }, 429);
    return chatMessage(req, b);
  }
  if (path === "lead") {
    if (limited(req, "lead", 10)) return json({ ok: false, message: "Too many messages. Please try again in a few minutes." }, 429);
    return saveLead(req, b);
  }
  if (path === "book") {
    if (limited(req, "book", 10)) return json({ ok: false, message: "Too many attempts. Give it a minute and try again." }, 429);
    const id = b.session;
    if (!validId(id)) return json({ error: "bad_request" }, 400);
    const s = await getSettings();
    const who = contactOf(b, s.booking.leads.askPhone);
    if (typeof who === "string") return json({ ok: false, message: who }, 400);
    const note = typeof b.note === "string" ? b.note.trim().slice(0, 600) : "";
    const what =
      b.type === "event"
        ? { type: "event" as const, eventId: String(b.eventId ?? ""), seats: Math.min(20, Math.max(1, Math.floor(Number(b.seats) || 1))) }
        : { type: "meeting" as const, start: typeof b.start === "string" ? b.start : "" };
    const done = await book(what, { ...who, ...(note ? { note } : {}) }, id);
    const when = whenText(s, done);
    const line = `Booked: ${done.title}${done.seats ? ` (${done.seats} seat${done.seats === 1 ? "" : "s"})` : ""}, ${when}.`;
    await update<Chat>("chats", id, (c) => {
      const at = new Date().toISOString();
      const chat: Chat = c ?? { id, createdAt: at, updatedAt: at, turns: [] };
      chat.turns.push({ from: "ai", text: line, at });
      chat.lead ??= { ...who, at };
      chat.bookings = [...(chat.bookings ?? []), done.id];
      chat.updatedAt = at;
      return chat;
    });
    return json({ ok: true, booking: bookingView(done, when), emailed: await mailReady(s) });
  }
  if (path === "cancel") {
    if (limited(req, "book", 10)) return json({ ok: false, message: "Too many attempts. Give it a minute and try again." }, 429);
    if (!validId(b.session) || typeof b.id !== "string") return json({ error: "bad_request" }, 400);
    const done = await cancelBooking(b.id, "visitor", b.session);
    const s = await getSettings();
    await update<Chat>("chats", b.session, (c) => {
      const at = new Date().toISOString();
      const chat: Chat = c ?? { id: b.session as string, createdAt: at, updatedAt: at, turns: [] };
      chat.turns.push({ from: "ai", text: `Cancelled: ${done.title}, ${whenText(s, done)}.`, at });
      chat.updatedAt = at;
      return chat;
    });
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}

/* ---------- Admin → Live Chat ---------- */

async function admin(req: Request, method: "GET" | "POST", path: string): Promise<Response> {
  const secure = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  if (method === "POST" && !sameOrigin(req)) return json({ ok: false, message: "Refused: not sent from this website." }, 403);

  if (path === "login" && method === "POST") {
    if (limited(req, "login", 8)) return json({ ok: false, message: "Too many tries. Wait 5 minutes." }, 429);
    const issues = setupIssues();
    if (issues.length) return json({ ok: false, setup: issues, message: `Add ${issues.join(" and ")} to the hosting settings first.` }, 400);
    const b = await body(req);
    if (typeof b.password !== "string" || !checkPassword(b.password)) return json({ ok: false, message: "That password isn't right." }, 401);
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(secure) });
  }
  if (path === "logout" && method === "POST") return json({ ok: true }, 200, { "Set-Cookie": signOutCookie(secure) });

  if (!(await isAdmin(req.headers))) return json({ ok: false, signIn: true, setup: setupIssues() }, 401);

  if (method === "GET") {
    const url = new URL(req.url);
    if (path === "state") return json(await state(req));
    if (path === "chats") {
      const list = await store.list<Chat>("chats", 200);
      return json({
        chats: list
          .filter((c) => c && c.turns)
          .map((c) => ({
            id: c.id,
            updatedAt: c.updatedAt,
            page: c.page ?? "",
            first: c.turns.find((t) => t.from === "me")?.text ?? c.lead?.message ?? (c.bookings?.length ? "Booked in the chat" : ""),
            messages: c.turns.filter((t) => t.from === "me").length,
            lead: c.lead ? `${c.lead.name} <${c.lead.email}>` : "",
            handoff: !!c.handoff,
            bookings: c.bookings?.length ?? 0,
            unknown: c.unknown ?? 0,
            usd: c.usd ?? 0,
          }))
          // a chat counts once the visitor typed something, left a message or booked (buttons alone count too)
          .filter((c) => c.messages > 0 || !!c.lead || c.bookings > 0),
      });
    }
    if (path === "chat") {
      const id = url.searchParams.get("id");
      return json({ chat: validId(id) ? await getChat(id) : null });
    }
    if (path === "bookings") {
      const s = await getSettings();
      const list = (await allBookings()).sort((a, b) => a.start.localeCompare(b.start));
      return json({ timeZone: s.booking.timeZone, bookings: list.map((b) => ({ ...b, when: whenText(s, b) })) });
    }
    return json({ error: "not_found" }, 404);
  }

  const b = await body(req);
  if (path === "settings") {
    const section = b.section as Section;
    if (!SECTIONS.includes(section)) return json({ ok: false, message: "Unknown section." }, 400);
    const settings = await saveSection(section, b.value);
    return json({ ok: true, settings });
  }
  if (path === "key") {
    const name = b.name as SecretName;
    if (!SECRET_NAMES.includes(name)) return json({ ok: false, message: "Unknown key." }, 400);
    if (b.remove === true) await removeSecret(name);
    else await saveSecret(name, typeof b.value === "string" ? b.value : "");
    return json({ ok: true, secrets: await secretsView(), ai: await aiView() });
  }
  if (path === "scan") {
    const s = await getSettings();
    const origin = new URL(req.url).origin;
    const start = (typeof b.url === "string" && b.url.trim()) || s.site.url || originOf(req, origin);
    if (limited(req, "scan", 6)) return json({ ok: false, message: "Give it a few minutes before scanning again." }, 429);
    const r = await scanSite(start, [livechatConfig.adminPath]);
    if (r.ok && !s.site.url) await saveSection("site", { url: start });
    return json({ ok: r.ok, message: r.message, knowledge: r.knowledge ? summary(r.knowledge) : null });
  }
  if (path === "suggest") return json({ ok: true, ...(await suggestQuestions()) });
  if (path === "unanswered") {
    if (typeof b.q === "string") await dismissUnanswered(b.q);
    return json({ ok: true, unanswered: await getUnanswered() });
  }
  if (path === "test-ai") return json({ ...(await testAi()), ai: await aiView() });
  if (path === "test-email") {
    const s = await getSettings();
    const to = (typeof b.to === "string" && b.to.trim()) || s.booking.leads.notify.split(",")[0]?.trim();
    if (!to) return json({ ok: false, message: "Add the owner's email in Booking → Lead emails first, or type an address." }, 400);
    const r = await sendMail({ to, subject: "Test from your website chat", text: "It works! Leads and bookings from the website chat will arrive like this." });
    return json({ ok: r.ok, message: r.ok ? `Sent to ${to}. Check the inbox (and spam).` : r.error });
  }
  if (path === "booking-cancel") {
    if (typeof b.id !== "string") return json({ error: "bad_request" }, 400);
    await cancelBooking(b.id, "owner");
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}

/** The site's public address (behind a proxy, the request URL may say localhost). */
function originOf(req: Request, fallback: string): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  return host ? `${proto.split(",")[0]}://${host.split(",")[0]}` : fallback;
}

const summary = (k: { url: string; at: string; pages: { url: string; title: string; text: string }[] }) => ({ url: k.url, at: k.at, pages: k.pages.map((p) => ({ url: p.url, title: p.title, chars: p.text.length })) });

async function aiView() {
  const status = await aiStatus();
  return { status, text: STATUS_TEXT[status], usage: await usageNow() };
}

async function state(req: Request) {
  const s = await getSettings();
  const k = await getKnowledge();
  return {
    settings: s,
    secrets: await secretsView(),
    canSaveSecrets: canSaveSecrets(),
    knowledge: k ? summary(k) : null,
    unanswered: await getUnanswered(),
    ai: await aiView(),
    emailReady: await mailReady(s),
    storage: storeMode(),
    origin: originOf(req, new URL(req.url).origin),
    adminPath: livechatConfig.adminPath,
  };
}
