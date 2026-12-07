// Last updated: 2026-12-07 14:05 — Live Chat kit: sending email to the owner (leads, bookings) and to visitors (confirmations).
import nodemailer from "nodemailer";
import type { Booking, Settings } from "../shared/types";
import { getSecret } from "./secrets";
import { getSettings } from "./settings";

/**
 * Two ways to send, chosen in Admin → Live Chat → Email:
 *   smtp    any mailbox's outgoing server (e.g. the hosting company's: SiteGround → Site → Email → Accounts)
 *   resend  Resend's API (resend.com), with a verified domain
 * With "none", nothing is emailed; leads and bookings are still saved and shown in the admin.
 */

export type Mail = { to: string; subject: string; text: string; replyTo?: string; ics?: string };
export type MailResult = { ok: boolean; error?: string };

export async function mailReady(s?: Settings): Promise<boolean> {
  const e = (s ?? (await getSettings())).email;
  if (e.provider === "smtp") return !!(e.smtpHost && e.smtpUser && e.fromAddress && (await getSecret("SMTP_PASSWORD")));
  if (e.provider === "resend") return !!(e.fromAddress && (await getSecret("RESEND_API_KEY")));
  return false;
}

export async function sendMail(m: Mail): Promise<MailResult> {
  const s = await getSettings();
  const e = s.email;
  if (!m.to || e.provider === "none") return { ok: false, error: "Email is off (Admin → Live Chat → Email)." };
  const fromName = (e.fromName || s.brand.business || "Website chat").replace(/["<>]/g, "");
  const from = `"${fromName}" <${e.fromAddress}>`;
  const attachments = m.ics ? [{ filename: "booking.ics", content: m.ics, contentType: "text/calendar; charset=utf-8" }] : [];
  try {
    if (e.provider === "smtp") {
      const pass = await getSecret("SMTP_PASSWORD");
      if (!e.smtpHost || !e.smtpUser || !pass || !e.fromAddress) return { ok: false, error: "SMTP isn't fully set up." };
      const t = nodemailer.createTransport({ host: e.smtpHost, port: e.smtpPort, secure: e.smtpPort === 465, auth: { user: e.smtpUser, pass }, connectionTimeout: 15_000 });
      await t.sendMail({ from, to: m.to, subject: m.subject, text: m.text, replyTo: m.replyTo, attachments });
      return { ok: true };
    }
    const key = await getSecret("RESEND_API_KEY");
    if (!key || !e.fromAddress) return { ok: false, error: "Resend isn't fully set up." };
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: m.to.split(",").map((x) => x.trim()).filter(Boolean),
        subject: m.subject,
        text: m.text,
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        ...(m.ics ? { attachments: [{ filename: "booking.ics", content: Buffer.from(m.ics).toString("base64") }] } : {}),
      }),
    });
    if (!r.ok) return { ok: false, error: `Resend ${r.status}: ${(await r.text()).slice(0, 200)}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 300) : String(err) };
  }
}

const icsDate = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** A calendar file (.ics) for the visitor's confirmation: Gmail, Outlook and Apple Calendar can add it in one tap. */
export function icsFile(b: Booking, s: Settings, what: "booked" | "cancelled"): string {
  const title = `${b.title}${s.brand.business ? ` — ${s.brand.business}` : ""}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//livechat-kit//EN",
    `METHOD:${what === "booked" ? "PUBLISH" : "CANCEL"}`,
    "BEGIN:VEVENT",
    `UID:${b.id}@livechat-kit`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(b.start)}`,
    `DTEND:${icsDate(b.end)}`,
    `SUMMARY:${icsText(title)}`,
    ...(b.type === "meeting" && s.booking.meetings.where ? [`LOCATION:${icsText(s.booking.meetings.where)}`] : []),
    `STATUS:${what === "booked" ? "CONFIRMED" : "CANCELLED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
