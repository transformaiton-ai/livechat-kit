// Last updated: 2026-12-07 14:05 — Live Chat kit: the owner's settings (Admin → Live Chat): defaults, checks, save per section.
import { DEFAULT_MODEL, MODELS } from "../shared/models";
import { HANDOFF, SECTIONS, TONES, type ButtonAction, type DayHours, type EventItem, type QA, type QuickButton, type Section, type Settings } from "../shared/types";
import { store, update } from "./store";
import { zonedToUtc, isTimeZone } from "./tz";

const serverTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

const id = () => Math.random().toString(36).slice(2, 10);

export function defaults(): Settings {
  const weekday = (open: boolean): DayHours => ({ open, from: "09:00", to: "17:00" });
  return {
    brand: { business: "", assistant: "Assistant", greeting: "Hi! 👋 How can I help you today?", launcher: "Chat with us", color: "#2563eb", logo: "", position: "right" },
    site: { url: "" },
    training: { qa: [], facts: "" },
    rules: {
      tone: "friendly",
      length: "short",
      always: "",
      never: "",
      handoff: ["asks", "complaint", "unknown"],
      handoffOther: "",
      buttons: [
        { id: "b1", label: "Opening hours", action: "ask", value: "What are your opening hours?" },
        { id: "b2", label: "Talk to a person", action: "person" },
      ],
    },
    booking: {
      timeZone: serverTz(),
      meetings: { mode: "off", title: "Meeting", minutes: 30, days: [weekday(false), weekday(true), weekday(true), weekday(true), weekday(true), weekday(true), weekday(false)], daysAhead: 14, noticeHours: 12, where: "", link: "" },
      events: { on: false, list: [] },
      leads: { notify: "", askPhone: true },
    },
    ai: { provider: "anthropic", model: DEFAULT_MODEL, paused: false, monthlyUsd: 5, dailyUsd: 1 },
    email: { provider: "none", fromName: "", fromAddress: "", smtpHost: "", smtpPort: 465, smtpUser: "" },
    install: { origins: "", hideOn: "/admin*" },
  };
}

let cache: { at: number; value: Settings } | null = null;

/** The settings, with defaults for anything never saved. Cached for 3 seconds. */
export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 3000) return cache.value;
  const saved = (await store.get<Partial<Settings>>("settings", "main").catch((e) => {
    console.error("[livechat] couldn't read the settings; using the defaults", e);
    return null;
  })) ?? {};
  const d = defaults();
  const value: Settings = { ...d, updatedAt: saved.updatedAt };
  for (const s of SECTIONS) (value as Record<Section, unknown>)[s] = { ...d[s], ...((saved[s] as object | undefined) ?? {}) };
  value.booking.meetings = { ...d.booking.meetings, ...(saved.booking?.meetings ?? {}) };
  value.booking.events = { ...d.booking.events, ...(saved.booking?.events ?? {}) };
  value.booking.leads = { ...d.booking.leads, ...(saved.booking?.leads ?? {}) };
  cache = { at: Date.now(), value };
  return value;
}

/* ---------- checks: nothing from the browser is trusted ---------- */

export class SettingsError extends Error {}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const oneLine = (v: unknown, max: number) => str(v, max).replace(/\s+/g, " ");
const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : fallback;
};
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const time = (v: unknown, fallback: string) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback);
const httpUrl = (v: unknown, max = 500) => {
  const s = oneLine(v, max);
  if (!s) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
};

function cleanLogo(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return "";
  if (/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(s)) {
    if (s.length > 400_000) throw new SettingsError("The logo is too big. Use an image under 250 KB.");
    return s;
  }
  const u = httpUrl(s);
  if (!u) throw new SettingsError("The logo should be an uploaded image or an https:// address.");
  return u;
}

function cleanButtons(v: unknown): QuickButton[] {
  const actions: ButtonAction[] = ["ask", "meeting", "event", "person", "link"];
  return arr(v)
    .slice(0, 6)
    .map((x) => {
      const b = obj(x);
      const action = pick(b.action, actions, "ask");
      const label = oneLine(b.label, 40);
      const value = action === "link" ? httpUrl(b.value) || (oneLine(b.value, 300).startsWith("/") ? oneLine(b.value, 300) : "") : action === "ask" ? oneLine(b.value, 300) : "";
      return { id: oneLine(b.id, 20) || id(), label, action, ...(value ? { value } : {}) };
    })
    .filter((b) => b.label);
}

function cleanQa(v: unknown): QA[] {
  return arr(v)
    .slice(0, 200)
    .map((x) => {
      const q = obj(x);
      return { id: oneLine(q.id, 20) || id(), q: oneLine(q.q, 300), a: str(q.a, 2000) };
    })
    .filter((q) => q.q && q.a);
}

function cleanEvents(v: unknown, tz: string): EventItem[] {
  return arr(v)
    .slice(0, 60)
    .map((x) => {
      const e = obj(x);
      const local = typeof e.local === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e.local) ? e.local : "";
      if (!local) return null;
      const start = new Date(zonedToUtc(local.slice(0, 10), local.slice(11, 16), tz)).toISOString();
      return {
        id: oneLine(e.id, 20) || id(),
        title: oneLine(e.title, 100),
        local,
        start,
        minutes: num(e.minutes, 15, 24 * 60, 90),
        seats: Math.floor(num(e.seats, 1, 1000, 10)),
        price: oneLine(e.price, 60),
        about: str(e.about, 600),
      };
    })
    .filter((e): e is EventItem => !!e && !!e.title)
    .sort((a, b) => a.start.localeCompare(b.start));
}

const emails = (v: unknown) =>
  str(v, 500)
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((e) => {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new SettingsError(`"${e}" doesn't look like an email address.`);
      return e;
    })
    .slice(0, 5)
    .join(", ");

/** Checks one section from the admin form and returns the clean value. */
export function clean(section: Section, input: unknown, current: Settings): Settings[Section] {
  const v = obj(input);
  switch (section) {
    case "brand": {
      const color = typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color.toLowerCase() : current.brand.color;
      return {
        business: oneLine(v.business, 80),
        assistant: oneLine(v.assistant, 40) || "Assistant",
        greeting: str(v.greeting, 400) || "Hi! How can I help you today?",
        launcher: oneLine(v.launcher, 30) || "Chat with us",
        color,
        logo: cleanLogo(v.logo),
        position: pick(v.position, ["right", "left"] as const, "right"),
      };
    }
    case "site":
      return { url: httpUrl(v.url) };
    case "training":
      return { qa: cleanQa(v.qa), facts: str(v.facts, 8000) };
    case "rules":
      return {
        tone: pick(v.tone, Object.keys(TONES) as Settings["rules"]["tone"][], "friendly"),
        length: pick(v.length, ["short", "medium"] as const, "short"),
        always: str(v.always, 2000),
        never: str(v.never, 2000),
        handoff: arr(v.handoff).filter((k): k is string => typeof k === "string" && k in HANDOFF),
        handoffOther: str(v.handoffOther, 400),
        buttons: cleanButtons(v.buttons),
      };
    case "booking": {
      const m = obj(v.meetings);
      const ev = obj(v.events);
      const leads = obj(v.leads);
      const tz = typeof v.timeZone === "string" && isTimeZone(v.timeZone) ? v.timeZone : current.booking.timeZone;
      const days = arr(m.days);
      const mode = pick(m.mode, ["builtin", "link", "off"] as const, "off");
      const link = httpUrl(m.link);
      if (mode === "link" && !link) throw new SettingsError("Paste the booking page address (for example your Cal.com or Calendly link).");
      return {
        timeZone: tz,
        meetings: {
          mode,
          title: oneLine(m.title, 60) || "Meeting",
          minutes: Math.floor(num(m.minutes, 10, 240, 30)),
          days: Array.from({ length: 7 }, (_, i) => {
            const d = obj(days[i]);
            const was = current.booking.meetings.days[i];
            return { open: typeof d.open === "boolean" ? d.open : was.open, from: time(d.from, was.from), to: time(d.to, was.to) };
          }),
          daysAhead: Math.floor(num(m.daysAhead, 1, 90, 14)),
          noticeHours: Math.floor(num(m.noticeHours, 0, 24 * 14, 12)),
          where: oneLine(m.where, 200),
          link,
        },
        events: { on: !!ev.on, list: cleanEvents(ev.list, tz) },
        leads: { notify: emails(leads.notify), askPhone: leads.askPhone !== false },
      };
    }
    case "ai":
      return {
        provider: pick(v.provider, ["anthropic", "none"] as const, "anthropic"),
        model: MODELS.some((m) => m.id === v.model) ? (v.model as string) : current.ai.model,
        paused: !!v.paused,
        monthlyUsd: num(v.monthlyUsd, 0, 100_000, current.ai.monthlyUsd),
        dailyUsd: num(v.dailyUsd, 0, 10_000, current.ai.dailyUsd),
      };
    case "email": {
      const from = oneLine(v.fromAddress, 200);
      if (from && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) throw new SettingsError("The 'from' address doesn't look like an email address.");
      return {
        provider: pick(v.provider, ["none", "smtp", "resend"] as const, "none"),
        fromName: oneLine(v.fromName, 80),
        fromAddress: from,
        smtpHost: oneLine(v.smtpHost, 200).replace(/[^A-Za-z0-9.-]/g, ""),
        smtpPort: Math.floor(num(v.smtpPort, 1, 65535, 465)),
        smtpUser: oneLine(v.smtpUser, 200),
      };
    }
    case "install":
      return {
        origins: str(v.origins, 2000)
          .split(/\s+/)
          .filter(Boolean)
          .map((o) => {
            try {
              return new URL(/^https?:\/\//i.test(o) ? o : `https://${o}`).origin;
            } catch {
              throw new SettingsError(`"${o}" isn't a website address.`);
            }
          })
          .join("\n"),
        hideOn: str(v.hideOn, 1000)
          .split(/\s+/)
          .filter((p) => p.startsWith("/"))
          .join("\n"),
      };
  }
}

export async function saveSection(section: Section, input: unknown): Promise<Settings> {
  if (!SECTIONS.includes(section)) throw new SettingsError("Unknown section.");
  const current = await getSettings();
  const value = clean(section, input, current);
  await update<Partial<Settings>>("settings", "main", (saved) => ({ ...(saved ?? {}), [section]: value, updatedAt: new Date().toISOString() }));
  cache = null;
  return getSettings();
}
