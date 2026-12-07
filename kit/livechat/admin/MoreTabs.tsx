// Last updated: 2026-12-07 14:05 — Live Chat kit admin: Booking, AI, Email, Install, Chats, Bookings.
"use client";

import { useEffect, useState } from "react";
import { MODELS, fmtUsd, per1000 } from "../shared/models";
import { WEEKDAYS, type Booking, type Chat, type SecretName, type SecretView, type Settings } from "../shared/types";
import { Card, Field, SaveBar, Seg, Toggle, newId, useSection, when, type Ctx } from "./ui";

const zones = (): string[] => {
  const f = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  try {
    return f ? f("timeZone") : [];
  } catch {
    return [];
  }
};

/* ---------- a saved key: shows only its last 4 characters ---------- */

function SecretBox({ ctx, name, label, hint, link }: { ctx: Ctx; name: SecretName; label: string; hint?: string; link?: string }) {
  const s = ctx.state.secrets[name];
  const [edit, setEdit] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const r = await ctx.post("key", { name, ...body });
    setBusy(false);
    ctx.toast(r.ok ? (body.remove ? "Removed" : "Saved") : r.message || "Not saved", !r.ok);
    if (r.ok) {
      ctx.setState((st) => ({ ...st, secrets: r.secrets as SecretView, ai: (r.ai as Ctx["state"]["ai"]) ?? st.ai }));
      setEdit(false);
      setValue("");
    }
  };
  if (!ctx.state.canSaveSecrets) return <p className="pill bad">Add LIVECHAT_SECRET to the hosting settings before saving keys.</p>;
  return (
    <Field label={label} hint={<>{hint} {link && <a href={link} target="_blank" rel="noreferrer">Open it ↗</a>}</>}>
      {s.set && !edit ? (
        <div className="row">
          <span className="pill ok">Saved: ••••{s.last4}</span>
          <span className="muted small">{when(s.at)}</span>
          <button type="button" className="btn ghost small" onClick={() => setEdit(true)}>Replace</button>
          <button type="button" className="btn danger small" disabled={busy} onClick={() => void send({ remove: true })}>Remove</button>
        </div>
      ) : (
        <div className="row">
          <input type="password" autoComplete="off" value={value} placeholder="Paste it here" onChange={(e) => setValue(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
          <button type="button" className="btn" disabled={!value.trim() || busy} onClick={() => void send({ value })}>Save</button>
          {edit && <button type="button" className="btn ghost" onClick={() => setEdit(false)}>Cancel</button>}
        </div>
      )}
    </Field>
  );
}

/* ---------- Booking ---------- */

export function BookingTab({ ctx }: { ctx: Ctx }) {
  const sec = useSection(ctx, "booking");
  const b = sec.draft;
  const m = b.meetings;
  const setM = (patch: Partial<Settings["booking"]["meetings"]>) => sec.set({ meetings: { ...m, ...patch } });
  const setDay = (i: number, patch: Partial<Settings["booking"]["meetings"]["days"][number]>) => setM({ days: m.days.map((d, n) => (n === i ? { ...d, ...patch } : d)) });
  const ev = b.events;
  const setEv = (i: number, patch: Partial<Settings["booking"]["events"]["list"][number]>) => sec.set({ events: { ...ev, list: ev.list.map((e, n) => (n === i ? { ...e, ...patch } : e)) } });
  const tzs = zones();
  return (
    <>
      <Card title="Meetings" hint="Appointments, calls or consultations the visitor books in the chat.">
        <Field label="How people book"><Seg value={m.mode} options={[["builtin", "Times set here"], ["link", "Booking link (Cal.com, Calendly…)"], ["off", "Off"]]} onChange={(v) => setM({ mode: v })} /></Field>
        {m.mode === "link" && (
          <Field label="Booking page address" hint="The chat shows a “Pick a time” button that opens this page.">
            <input type="url" value={m.link} placeholder="https://cal.com/your-name/30min" onChange={(e) => setM({ link: e.target.value })} />
          </Field>
        )}
        {m.mode === "builtin" && (
          <>
            <div className="two">
              <Field label="What it’s called"><input type="text" value={m.title} maxLength={60} placeholder="e.g. Catering chat" onChange={(e) => setM({ title: e.target.value })} /></Field>
              <Field label="Where" hint="Shown to the visitor and in the confirmation."><input type="text" value={m.where} maxLength={200} placeholder="e.g. At the shop, or a phone call" onChange={(e) => setM({ where: e.target.value })} /></Field>
            </div>
            <Field label="Length"><Seg value={m.minutes} options={[[15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 hour"], [90, "1½ hours"]]} onChange={(v) => setM({ minutes: v })} /></Field>
            <Field label="Hours you take meetings">
              <div className="days">
                {m.days.map((d, i) => (
                  <div key={i} style={{ display: "contents" }}>
                    <label className="row"><input type="checkbox" checked={d.open} onChange={(e) => setDay(i, { open: e.target.checked })} /> {WEEKDAYS[i]}</label>
                    <div className="hrs">
                      {d.open ? (<><input type="time" value={d.from} onChange={(e) => setDay(i, { from: e.target.value })} /> to <input type="time" value={d.to} onChange={(e) => setDay(i, { to: e.target.value })} /></>) : <span className="muted small">Closed</span>}
                    </div>
                  </div>
                ))}
              </div>
            </Field>
            <div className="two">
              <Field label="How far ahead"><Seg value={m.daysAhead} options={[[7, "1 week"], [14, "2 weeks"], [30, "1 month"], [60, "2 months"]]} onChange={(v) => setM({ daysAhead: v })} /></Field>
              <Field label="Notice needed"><Seg value={m.noticeHours} options={[[0, "None"], [2, "2 h"], [12, "12 h"], [24, "1 day"], [48, "2 days"]]} onChange={(v) => setM({ noticeHours: v })} /></Field>
            </div>
          </>
        )}
      </Card>

      <Card title="Events" hint="Tastings, classes, workshops: visitors book seats in the chat." right={<Toggle on={ev.on} label={ev.on ? "On" : "Off"} onChange={(on) => sec.set({ events: { ...ev, on } })} />}>
        {ev.on && (
          <>
            {ev.list.map((e, i) => (
              <div key={e.id} className="item">
                <div className="item-top">
                  <input type="text" value={e.title} maxLength={100} placeholder="Event name, e.g. Latte art class" onChange={(x) => setEv(i, { title: x.target.value })} />
                  <button type="button" className="x" aria-label="Delete" onClick={() => sec.set({ events: { ...ev, list: ev.list.filter((_, n) => n !== i) } })}>×</button>
                </div>
                <div className="two">
                  <Field label="Date and time"><input type="datetime-local" value={e.local} onChange={(x) => setEv(i, { local: x.target.value })} /></Field>
                  <Field label="Seats"><input type="number" min={1} max={1000} value={e.seats} onChange={(x) => setEv(i, { seats: Number(x.target.value) })} /></Field>
                  <Field label="Length (minutes)"><input type="number" min={15} max={1440} step={15} value={e.minutes} onChange={(x) => setEv(i, { minutes: Number(x.target.value) })} /></Field>
                  <Field label="Price (as shown)"><input type="text" value={e.price} maxLength={60} placeholder="e.g. £25, or Free" onChange={(x) => setEv(i, { price: x.target.value })} /></Field>
                </div>
                <Field label="About it (optional)"><textarea rows={2} value={e.about} maxLength={600} onChange={(x) => setEv(i, { about: x.target.value })} /></Field>
              </div>
            ))}
            <button type="button" className="btn ghost" style={{ marginBottom: 14 }} onClick={() => sec.set({ events: { ...ev, list: [...ev.list, { id: newId(), title: "", start: "", local: "", minutes: 90, seats: 10, price: "", about: "" }] } })}>+ Add an event</button>
            {ev.list.some((e) => !e.local || !e.title) && <p className="hint">Events without a name or date are left out when you save.</p>}
          </>
        )}
      </Card>

      <Card title="Leads and time zone">
        <Field label="Owner’s email for leads and bookings" hint="Every “Talk to a person” message and every booking is emailed here (needs the Email tab set up). Several: separate with commas.">
          <input type="text" value={b.leads.notify} placeholder="owner@example.com" onChange={(e) => sec.set({ leads: { ...b.leads, notify: e.target.value } })} />
        </Field>
        <Toggle on={b.leads.askPhone} label="Phone number required when booking" onChange={(askPhone) => sec.set({ leads: { ...b.leads, askPhone } })} />
        <Field label="The business’s time zone" hint="Opening hours and event times are in this time zone.">
          {tzs.length ? (
            <select value={b.timeZone} onChange={(e) => sec.set({ timeZone: e.target.value })}>{tzs.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</select>
          ) : (
            <input type="text" value={b.timeZone} onChange={(e) => sec.set({ timeZone: e.target.value })} />
          )}
        </Field>
      </Card>
      <SaveBar dirty={sec.dirty} saving={sec.saving} onSave={() => void sec.save()} onReset={sec.reset} />
    </>
  );
}

/* ---------- AI ---------- */

export function AiTab({ ctx }: { ctx: Ctx }) {
  const sec = useSection(ctx, "ai");
  const a = sec.draft;
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const u = ctx.state.ai.usage;
  const live = ctx.state.ai.status === "live";
  return (
    <>
      <Card title="The AI" hint="With the AI off, the chat still works: it answers from your Training answers and facts, and booking and messages work as normal." right={<span className={`pill ${live ? "ok" : "warn"}`}>AI: {ctx.state.ai.text}</span>}>
        <Field label="Who answers"><Seg value={a.provider} options={[["anthropic", "Claude (Anthropic)"], ["none", "No AI: fixed answers only"]]} onChange={(v) => sec.set({ provider: v })} /></Field>
        {a.provider === "anthropic" && (
          <>
            <SecretBox ctx={ctx} name="ANTHROPIC_API_KEY" label="Anthropic API key" hint="Make one at console.anthropic.com → API keys, in a workspace with a spend limit, used only for this website." link="https://console.anthropic.com/settings/keys" />
            <Field label="Model">
              {MODELS.map((m) => (
                <button key={m.id} type="button" className={`model ${a.model === m.id ? "on" : ""}`} onClick={() => sec.set({ model: m.id })}>
                  <b>{m.label}</b> <span className="muted small">· about {fmtUsd(per1000(m))} per 1,000 answers</span>
                  <div className="small muted">{m.note}</div>
                </button>
              ))}
            </Field>
          </>
        )}
      </Card>
      {a.provider === "anthropic" && (
        <Card title="Spend caps" hint="When a cap is reached, the chat switches to fixed answers until the next day or month. 0 means no cap.">
          <div className="two">
            <Field label={`Per month (this month so far: ${fmtUsd(u.month.usd)}, ${u.month.calls} answers)`}>
              <div className="row">
                <Seg value={a.monthlyUsd} options={[[2, "$2"], [5, "$5"], [10, "$10"], [25, "$25"]]} onChange={(v) => sec.set({ monthlyUsd: v })} />
                <input type="number" min={0} step={1} value={a.monthlyUsd} style={{ width: 90 }} onChange={(e) => sec.set({ monthlyUsd: Number(e.target.value) })} aria-label="Monthly cap in dollars" />
              </div>
            </Field>
            <Field label={`Per day (today so far: ${fmtUsd(u.today.usd)})`}>
              <div className="row">
                <Seg value={a.dailyUsd} options={[[0.5, "$0.50"], [1, "$1"], [3, "$3"]]} onChange={(v) => sec.set({ dailyUsd: v })} />
                <input type="number" min={0} step={0.5} value={a.dailyUsd} style={{ width: 90 }} onChange={(e) => sec.set({ dailyUsd: Number(e.target.value) })} aria-label="Daily cap in dollars" />
              </div>
            </Field>
          </div>
          <Toggle on={a.paused} label="Pause the AI (fixed answers only, for now)" onChange={(paused) => sec.set({ paused })} />
          <div className="row" style={{ marginBottom: 14 }}>
            <button type="button" className="btn ghost" disabled={busy || sec.dirty} onClick={async () => { setBusy(true); const r = await ctx.post("test-ai", {}); setBusy(false); setTest({ ok: !!r.ok, message: String(r.message ?? "") }); if (r.ai) ctx.setState((s) => ({ ...s, ai: r.ai as Ctx["state"]["ai"] })); }}>{busy ? "Testing…" : "Test the AI"}</button>
            {sec.dirty && <span className="muted small">Save first, then test.</span>}
            {test && <span className={`pill ${test.ok ? "ok" : "bad"}`}>{test.ok ? `Works: “${test.message}”` : test.message}</span>}
          </div>
        </Card>
      )}
      <SaveBar dirty={sec.dirty} saving={sec.saving} onSave={() => void sec.save()} onReset={sec.reset} />
    </>
  );
}

/* ---------- Email ---------- */

export function EmailTab({ ctx }: { ctx: Ctx }) {
  const sec = useSection(ctx, "email");
  const e = sec.draft;
  const [to, setTo] = useState(ctx.state.settings.booking.leads.notify.split(",")[0]?.trim() ?? "");
  const [res, setRes] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Card title="Sending email" hint="Used for lead and booking emails to the owner, and booking confirmations to visitors." right={<span className={`pill ${ctx.state.emailReady ? "ok" : "warn"}`}>{ctx.state.emailReady ? "Ready" : "Not set up"}</span>}>
        <Field label="Send with"><Seg value={e.provider} options={[["none", "Off"], ["smtp", "A mailbox (SMTP)"], ["resend", "Resend"]]} onChange={(v) => sec.set({ provider: v })} /></Field>
        {e.provider !== "none" && (
          <div className="two">
            <Field label="From name"><input type="text" value={e.fromName} placeholder={ctx.state.settings.brand.business || "Business name"} onChange={(x) => sec.set({ fromName: x.target.value })} /></Field>
            <Field label="From address" hint={e.provider === "resend" ? "On a domain verified in Resend." : "Usually the mailbox below."}><input type="email" value={e.fromAddress} placeholder="hello@example.com" onChange={(x) => sec.set({ fromAddress: x.target.value })} /></Field>
          </div>
        )}
        {e.provider === "smtp" && (
          <>
            <p className="hint">On SiteGround: Site Tools → Email → Accounts → the mailbox’s ⋮ menu → Mail Configuration → “Manual settings”.</p>
            <div className="two">
              <Field label="Outgoing server (SMTP host)"><input type="text" value={e.smtpHost} placeholder="mail.example.com" onChange={(x) => sec.set({ smtpHost: x.target.value })} /></Field>
              <Field label="Port"><Seg value={e.smtpPort} options={[[465, "465 (SSL)"], [587, "587 (TLS)"]]} onChange={(v) => sec.set({ smtpPort: v })} /></Field>
              <Field label="Username"><input type="text" value={e.smtpUser} placeholder="hello@example.com" onChange={(x) => sec.set({ smtpUser: x.target.value })} /></Field>
            </div>
            <SecretBox ctx={ctx} name="SMTP_PASSWORD" label="Mailbox password" />
          </>
        )}
        {e.provider === "resend" && <SecretBox ctx={ctx} name="RESEND_API_KEY" label="Resend API key" hint="Starts with re_. resend.com → API Keys." link="https://resend.com/api-keys" />}
      </Card>
      {e.provider !== "none" && (
        <Card title="Send a test">
          <div className="row" style={{ marginBottom: 14 }}>
            <input type="email" value={to} placeholder="you@example.com" onChange={(x) => setTo(x.target.value)} style={{ flex: 1, minWidth: 200 }} />
            <button type="button" className="btn ghost" disabled={busy || sec.dirty} onClick={async () => { setBusy(true); const r = await ctx.post("test-email", { to }); setBusy(false); setRes({ ok: !!r.ok, message: String(r.message ?? "") }); }}>{busy ? "Sending…" : "Send test email"}</button>
          </div>
          {sec.dirty && <p className="hint">Save first, then test.</p>}
          {res && <p className={`pill ${res.ok ? "ok" : "bad"}`} style={{ whiteSpace: "normal" }}>{res.message}</p>}
        </Card>
      )}
      <SaveBar dirty={sec.dirty} saving={sec.saving} onSave={() => void sec.save()} onReset={sec.reset} />
    </>
  );
}

/* ---------- Install ---------- */

export function InstallTab({ ctx }: { ctx: Ctx }) {
  const sec = useSection(ctx, "install");
  const tag = `<script src="${ctx.state.origin}/livechat/widget.js" async></script>`;
  return (
    <>
      <Card title="On this website" hint="The chat is already on every page of this website. Nothing to do.">
        <p className="small">Open it from your own buttons or links:</p>
        <pre>{`<a href="#chat">Chat with us</a>\n<button data-livechat="meeting">Book a meeting</button>\n<button data-livechat="event">See our events</button>\n<button data-livechat="person">Contact us</button>`}</pre>
        <div style={{ height: 12 }} />
      </Card>
      <Card title="On another website (WordPress, Wix, any HTML)" hint="Paste this line before </body> (WordPress: the WPCode plugin → Add Snippet → HTML → Site Wide Footer). Then add that website below.">
        <pre>{tag}</pre>
        <div className="row" style={{ margin: "10px 0 14px" }}>
          <button type="button" className="btn ghost small" onClick={() => void navigator.clipboard?.writeText(tag).then(() => ctx.toast("Copied"))}>Copy</button>
        </div>
        <Field label="Other websites allowed to show this chat" hint="One per line, e.g. https://www.example.com. Others are refused, so nobody can use your AI on their site.">
          <textarea rows={3} value={sec.draft.origins} onChange={(e) => sec.set({ origins: e.target.value })} />
        </Field>
      </Card>
      <Card title="Hide the chat button" hint="Pages where the button doesn’t show, one per line. A * at the end means “and everything under it”.">
        <textarea rows={3} value={sec.draft.hideOn} onChange={(e) => sec.set({ hideOn: e.target.value })} />
        <p className="hint">The admin pages ({ctx.state.adminPath}) never show it. Data is saved in: <b>{ctx.state.storage === "supabase" ? "Supabase" : "files on this server (.livechat-data)"}</b>.</p>
      </Card>
      <SaveBar dirty={sec.dirty} saving={sec.saving} onSave={() => void sec.save()} onReset={sec.reset} />
    </>
  );
}

/* ---------- Chats ---------- */

type ChatRow = { id: string; updatedAt: string; page: string; first: string; messages: number; lead: string; handoff: boolean; bookings: number; unknown: number; usd: number };

export function ChatsTab({ ctx }: { ctx: Ctx }) {
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [open, setOpen] = useState<Chat | null>(null);
  useEffect(() => {
    void ctx.get("chats").then((r) => setRows((r.chats as ChatRow[]) ?? []));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the tab opens
  if (open) {
    return (
      <Card title={open.lead ? `${open.lead.name} · ${open.lead.email}${open.lead.phone ? ` · ${open.lead.phone}` : ""}` : "Visitor"} hint={`${when(open.createdAt)} · ${open.page ?? ""}${open.usd ? ` · AI cost ${fmtUsd(open.usd)}` : ""}`} right={<button type="button" className="btn ghost" onClick={() => setOpen(null)}>← All chats</button>}>
        {open.lead?.message && <p className="pill warn" style={{ whiteSpace: "normal" }}>Message for the team: {open.lead.message}</p>}
        <div className="chatlog">
          {open.turns.map((t, i) => <div key={i} className={`bub ${t.from}`}>{t.text}</div>)}
        </div>
        <div style={{ height: 10 }} />
      </Card>
    );
  }
  return (
    <Card title="Chats" hint="Every conversation, newest first.">
      {!rows && <p className="hint">Loading…</p>}
      {rows?.length === 0 && <p className="hint">No chats yet.</p>}
      <ul className="list">
        {rows?.map((c) => (
          <li key={c.id} style={{ cursor: "pointer" }} onClick={() => void ctx.get(`chat?id=${c.id}`).then((r) => setOpen(r.chat as Chat))}>
            <span className="muted small" style={{ width: 110, flex: "none" }}>{when(c.updatedAt)}</span>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.first}</span>
            {c.lead && <span className="pill ok">{c.lead.split(" <")[0]}</span>}
            {c.handoff && <span className="pill warn">Wants a person</span>}
            {c.bookings > 0 && <span className="pill ok">Booked</span>}
            {c.unknown > 0 && <span className="pill">{c.unknown} unanswered</span>}
            <span className="muted small">{c.messages} msg</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Bookings ---------- */

export function BookingsTab({ ctx }: { ctx: Ctx }) {
  const [list, setList] = useState<(Booking & { when: string })[] | null>(null);
  const [tz, setTz] = useState("");
  const load = () => void ctx.get("bookings").then((r) => { setList((r.bookings as (Booking & { when: string })[]) ?? []); setTz(String(r.timeZone ?? "")); });
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the tab opens
  const now = Date.now();
  const upcoming = (list ?? []).filter((b) => Date.parse(b.end) > now);
  const past = (list ?? []).filter((b) => Date.parse(b.end) <= now).reverse();
  const row = (b: Booking & { when: string }) => (
    <li key={b.id}>
      <span style={{ width: 150, flex: "none" }} className="small"><b>{b.when}</b></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        {b.title}{b.seats ? ` · ${b.seats} seat${b.seats === 1 ? "" : "s"}` : ""}<br />
        <span className="muted small">{b.name} · <a href={`mailto:${b.email}`}>{b.email}</a>{b.phone ? ` · ${b.phone}` : ""}{b.note ? ` · “${b.note}”` : ""}</span>
      </span>
      {b.status === "cancelled" ? <span className="pill bad">Cancelled</span> : Date.parse(b.end) > now ? (
        <button type="button" className="btn danger small" onClick={async () => { if (!window.confirm(`Cancel ${b.name}’s booking? They will be emailed.`)) return; const r = await ctx.post("booking-cancel", { id: b.id }); ctx.toast(r.ok ? "Cancelled" : r.message || "Not cancelled", !r.ok); load(); }}>Cancel</button>
      ) : null}
    </li>
  );
  return (
    <>
      <Card title={`Upcoming (${upcoming.filter((b) => b.status === "booked").length})`} hint={tz ? `Times in ${tz.replace(/_/g, " ")}.` : undefined}>
        {!list && <p className="hint">Loading…</p>}
        {list && !upcoming.length && <p className="hint">No upcoming bookings.</p>}
        <ul className="list">{upcoming.map(row)}</ul>
      </Card>
      {past.length > 0 && <Card title="Past"><ul className="list">{past.slice(0, 50).map(row)}</ul></Card>}
    </>
  );
}
