// Last updated: 2026-12-07 14:05 — Live Chat kit: settings and shapes shared by the admin screen (browser) and the server. No server-only imports here.

export type Tone = "friendly" | "professional" | "playful";
export type ButtonAction = "ask" | "meeting" | "event" | "person" | "link";
export type QuickButton = { id: string; label: string; action: ButtonAction; value?: string };
/** One weekday's hours for meetings: open or closed, from and to as "HH:MM" (the business's time zone). */
export type DayHours = { open: boolean; from: string; to: string };
/** An event people can book seats for. `start` is ISO (UTC); `local` is the date and time the owner typed. */
export type EventItem = { id: string; title: string; start: string; local: string; minutes: number; seats: number; price: string; about: string };
export type QA = { id: string; q: string; a: string };

export type Settings = {
  brand: {
    /** the client's business name, e.g. "Bean & Bloom Coffee" */
    business: string;
    /** the assistant's name in the chat header */
    assistant: string;
    greeting: string;
    /** text on the corner button */
    launcher: string;
    /** main colour, #rrggbb */
    color: string;
    /** a small image as a data: URL (uploaded in the admin) or an https:// address; empty = the first letter */
    logo: string;
    position: "right" | "left";
  };
  site: { url: string };
  training: { qa: QA[]; facts: string };
  rules: {
    tone: Tone;
    length: "short" | "medium";
    /** what it should always do or say (one per line) */
    always: string;
    /** what it must never say or do (one per line) */
    never: string;
    /** when to offer a person: keys of HANDOFF */
    handoff: string[];
    handoffOther: string;
    /** the buttons under the greeting */
    buttons: QuickButton[];
  };
  booking: {
    timeZone: string;
    meetings: {
      mode: "builtin" | "link" | "off";
      title: string;
      minutes: number;
      /** Sunday first */
      days: DayHours[];
      daysAhead: number;
      noticeHours: number;
      where: string;
      /** Cal.com / Calendly / any booking page, when mode is "link" */
      link: string;
    };
    events: { on: boolean; list: EventItem[] };
    leads: { notify: string; askPhone: boolean };
  };
  ai: {
    provider: "anthropic" | "none";
    model: string;
    paused: boolean;
    monthlyUsd: number;
    dailyUsd: number;
  };
  email: {
    provider: "none" | "smtp" | "resend";
    fromName: string;
    fromAddress: string;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
  };
  install: {
    /** other websites allowed to show this chat with the script tag, one per line */
    origins: string;
    /** paths where the chat button is hidden, one per line; * at the end matches the rest */
    hideOn: string;
  };
  updatedAt?: string;
};

export type Section = Exclude<keyof Settings, "updatedAt">;
export const SECTIONS: Section[] = ["brand", "site", "training", "rules", "booking", "ai", "email", "install"];

/** When the assistant offers to pass the chat to a person. */
export const HANDOFF: Record<string, string> = {
  asks: "They ask for a person",
  complaint: "A complaint or an unhappy customer",
  unknown: "It can't answer the question",
  allergy: "Allergies, health or safety questions",
  money: "Refunds, payments or prices not listed",
  big: "Large orders, catering or private events",
};

export const TONES: Record<Tone, string> = {
  friendly: "Friendly and warm",
  professional: "Professional and calm",
  playful: "Playful, light emoji",
};

export const ACTIONS: Record<ButtonAction, string> = {
  ask: "Ask a question",
  meeting: "Book a meeting",
  event: "Show events",
  person: "Talk to a person",
  link: "Open a page",
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The secrets the admin can save (encrypted on the server; the browser only ever sees the last 4 characters). */
export const SECRET_NAMES = ["ANTHROPIC_API_KEY", "SMTP_PASSWORD", "RESEND_API_KEY"] as const;
export type SecretName = (typeof SECRET_NAMES)[number];
export type SecretView = Record<SecretName, { set: boolean; last4: string; at: string }>;

/** What the widget gets from GET /api/livechat/config. */
export type PublicConfig = {
  brand: Settings["brand"];
  buttons: QuickButton[];
  live: boolean;
  meetings: { mode: Settings["booking"]["meetings"]["mode"]; title: string; minutes: number; where: string; link: string };
  events: boolean;
  askPhone: boolean;
  hideOn: string[];
};

export type ChatTurn = { from: "me" | "ai"; text: string; at: string; actions?: string[] };

export type Lead = { name: string; email: string; phone?: string; message?: string; at: string };

export type Chat = {
  id: string;
  createdAt: string;
  updatedAt: string;
  page?: string;
  ip?: string;
  country?: string;
  turns: ChatTurn[];
  lead?: Lead;
  handoff?: boolean;
  bookings?: string[];
  usd?: number;
  /** questions in this chat that the knowledge didn't cover */
  unknown?: number;
};

export type Booking = {
  id: string;
  type: "meeting" | "event";
  title: string;
  start: string;
  end: string;
  eventId?: string;
  seats?: number;
  name: string;
  email: string;
  phone?: string;
  note?: string;
  status: "booked" | "cancelled";
  chat?: string;
  createdAt: string;
  cancelledAt?: string;
  cancelledBy?: "visitor" | "owner";
};

export type Unanswered = { q: string; at: string; chat?: string };
export type KnowledgePage = { url: string; title: string; text: string };
export type Knowledge = { url: string; at: string; pages: KnowledgePage[] };
