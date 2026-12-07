// Last updated: 2026-12-07 14:05 — Live Chat kit: built-in booking (meeting times from opening hours, seats at events), cancelling, emails.
import { randomUUID } from "crypto";
import type { Booking, EventItem, Settings } from "../shared/types";
import { sendMail, icsFile } from "./mail";
import { getSettings } from "./settings";
import { serial, store } from "./store";
import { addDays, label, partsIn, zonedToUtc } from "./tz";

const MIN = 60_000;

export async function allBookings(limit = 1000): Promise<Booking[]> {
  return (await store.list<Booking>("bookings", limit).catch(() => [] as Booking[])).filter((b) => b && b.id);
}

/** Open meeting times: [{ date, times: ISO[] }], from the weekly hours, minus booked ones, minus the notice period. */
export async function meetingSlots(): Promise<{ date: string; times: string[] }[]> {
  const s = await getSettings();
  const m = s.booking.meetings;
  if (m.mode !== "builtin") return [];
  const tz = s.booking.timeZone;
  const taken = (await allBookings()).filter((b) => b.status === "booked" && b.type === "meeting").map((b) => [Date.parse(b.start), Date.parse(b.end)] as const);
  const earliest = Date.now() + m.noticeHours * 60 * MIN;
  const today = partsIn(Date.now(), tz).date;
  const out: { date: string; times: string[] }[] = [];
  for (let i = 0; i <= m.daysAhead && out.length < 14; i++) {
    const date = addDays(today, i);
    const noon = zonedToUtc(date, "12:00", tz);
    const day = m.days[partsIn(noon, tz).wd];
    if (!day?.open) continue;
    const from = zonedToUtc(date, day.from, tz);
    const to = zonedToUtc(date, day.to, tz);
    const times: string[] = [];
    for (let t = from; t + m.minutes * MIN <= to; t += m.minutes * MIN) {
      const end = t + m.minutes * MIN;
      if (t < earliest) continue;
      if (taken.some(([a, b]) => t < b && end > a)) continue;
      times.push(new Date(t).toISOString());
    }
    if (times.length) out.push({ date, times });
  }
  return out;
}

export type EventView = EventItem & { left: number };

/** Upcoming events with seats left. */
export async function upcomingEvents(): Promise<EventView[]> {
  const s = await getSettings();
  if (!s.booking.events.on) return [];
  const booked = (await allBookings()).filter((b) => b.status === "booked" && b.type === "event");
  return s.booking.events.list
    .filter((e) => Date.parse(e.start) > Date.now())
    .map((e) => ({ ...e, left: Math.max(0, e.seats - booked.filter((b) => b.eventId === e.id).reduce((n, b) => n + (b.seats ?? 1), 0)) }));
}

export class BookingError extends Error {
  constructor(message: string, public taken = false) {
    super(message);
  }
}

type Who = { name: string; email: string; phone?: string; note?: string };

/** Books a meeting time or seats at an event. One booking at a time, so two people can't take the last seat. */
export function book(input: { type: "meeting"; start: string } | { type: "event"; eventId: string; seats: number }, who: Who, chat?: string): Promise<Booking> {
  return serial("booking", async () => {
    const s = await getSettings();
    const now = new Date().toISOString();
    let b: Booking;
    if (input.type === "meeting") {
      const m = s.booking.meetings;
      if (m.mode !== "builtin") throw new BookingError("Booking meetings isn't open right now.");
      const open = (await meetingSlots()).some((d) => d.times.includes(input.start));
      if (!open) throw new BookingError("That time was just taken. Please pick another.", true);
      const start = Date.parse(input.start);
      b = { id: randomUUID(), type: "meeting", title: m.title, start: input.start, end: new Date(start + m.minutes * MIN).toISOString(), ...who, status: "booked", chat, createdAt: now };
    } else {
      const e = (await upcomingEvents()).find((x) => x.id === input.eventId);
      if (!e) throw new BookingError("That event isn't open for booking any more.");
      if (e.left < input.seats) throw new BookingError(e.left ? `Only ${e.left} seat${e.left === 1 ? "" : "s"} left.` : "That event is full.", true);
      b = { id: randomUUID(), type: "event", title: e.title, start: e.start, end: new Date(Date.parse(e.start) + e.minutes * MIN).toISOString(), eventId: e.id, seats: input.seats, ...who, status: "booked", chat, createdAt: now };
    }
    await store.put("bookings", b.id, b); // saved before any email is tried
    void bookingEmails(s, b, "booked");
    return b;
  });
}

export async function cancelBooking(id: string, by: "visitor" | "owner", chat?: string): Promise<Booking> {
  return serial("booking", async () => {
    const b = await store.get<Booking>("bookings", id);
    if (!b || (by === "visitor" && b.chat !== chat)) throw new BookingError("Booking not found.");
    if (b.status === "cancelled") return b;
    const next: Booking = { ...b, status: "cancelled", cancelledAt: new Date().toISOString(), cancelledBy: by };
    await store.put("bookings", id, next);
    void bookingEmails(await getSettings(), next, "cancelled");
    return next;
  });
}

export const whenText = (s: Settings, b: Booking) => label(Date.parse(b.start), s.booking.timeZone);

/** The owner always hears about a booking; the visitor gets a confirmation (with a calendar file) when email is set up. */
async function bookingEmails(s: Settings, b: Booking, what: "booked" | "cancelled"): Promise<void> {
  const business = s.brand.business || "us";
  const when = whenText(s, b);
  const what1 = b.type === "event" ? `${b.title} (${b.seats} seat${b.seats === 1 ? "" : "s"})` : b.title;
  const where = b.type === "meeting" ? s.booking.meetings.where : "";
  if (s.booking.leads.notify) {
    await sendMail({
      to: s.booking.leads.notify,
      replyTo: b.email,
      subject: what === "booked" ? `New booking: ${what1}, ${when}` : `Cancelled: ${what1}, ${when}`,
      text: [
        what === "booked" ? `${b.name} booked through the website chat.` : `${b.name}'s booking was cancelled${b.cancelledBy === "owner" ? " in the admin" : " by them in the chat"}.`,
        "",
        `What: ${what1}`,
        `When: ${when} (${s.booking.timeZone})`,
        `Name: ${b.name}`,
        `Email: ${b.email}`,
        ...(b.phone ? [`Phone: ${b.phone}`] : []),
        ...(b.note ? ["", `Note: ${b.note}`] : []),
        "",
        "All bookings: Admin → Live Chat → Bookings.",
      ].join("\n"),
    }).catch((e) => console.error("[livechat] owner email failed", e));
  }
  await sendMail({
    to: b.email,
    subject: what === "booked" ? `You're booked: ${what1}, ${when}` : `Cancelled: ${what1}, ${when}`,
    text: [
      `Hi ${b.name.split(" ")[0]},`,
      "",
      what === "booked" ? `You're booked with ${business}:` : `Your booking with ${business} is cancelled:`,
      `${what1}`,
      `${when} (${s.booking.timeZone.replace(/_/g, " ")})`,
      ...(where ? [where] : []),
      "",
      what === "booked" ? "To change it, just reply to this email." : "You're welcome to book again any time.",
    ].join("\n"),
    replyTo: s.booking.leads.notify.split(",")[0]?.trim() || undefined,
    ics: icsFile(b, s, what),
  }).catch((e) => console.error("[livechat] visitor email failed", e));
}
