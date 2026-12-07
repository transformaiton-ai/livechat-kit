// Last updated: 2026-12-07 14:05 — Live Chat kit admin: Look (branding), Website scan, Training, Rules & tone.
"use client";

import { useState } from "react";
import { ACTIONS, HANDOFF, TONES, type ButtonAction, type QA, type Settings, type Unanswered } from "../shared/types";
import { Card, Field, SaveBar, Seg, newId, useSection, when, type Ctx, type KnowledgeSummary } from "./ui";

const COLORS = ["#2563eb", "#0f766e", "#7c3aed", "#db2777", "#ea580c", "#6f4e37", "#111827"];

const textOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 160 ? "#111" : "#fff";
};

/** Makes an uploaded logo small (160 px, PNG) so it loads fast in the chat. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn’t read that file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That isn’t an image the browser can read."));
      img.onload = () => {
        const size = 160;
        const scale = Math.min(size / img.width, size / img.height, 1);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/png"));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- Look ---------- */

export function LookTab({ ctx }: { ctx: Ctx }) {
  const sec = useSection(ctx, "brand");
  const b = sec.draft;
  const fg = textOn(b.color);
  const initial = (b.business || b.assistant || "?").trim().charAt(0).toUpperCase();
  const logo = (
    <span className="pv-logo" style={{ color: b.color }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {b.logo ? <img src={b.logo} alt="" /> : initial}
    </span>
  );
  return (
    <>
      <div className="two">
        <Card title="Name and words" hint="What visitors see in the chat.">
          <Field label="Business name"><input type="text" value={b.business} maxLength={80} placeholder="e.g. Bean & Bloom Coffee" onChange={(e) => sec.set({ business: e.target.value })} /></Field>
          <Field label="Assistant’s name"><input type="text" value={b.assistant} maxLength={40} onChange={(e) => sec.set({ assistant: e.target.value })} /></Field>
          <Field label="Greeting" hint="The first message in the chat."><textarea rows={3} value={b.greeting} maxLength={400} onChange={(e) => sec.set({ greeting: e.target.value })} /></Field>
          <Field label="Text on the chat button"><input type="text" value={b.launcher} maxLength={30} onChange={(e) => sec.set({ launcher: e.target.value })} /></Field>
        </Card>
        <div>
          <Card title="Colour, logo, position">
            <Field label="Main colour">
              <div className="row">
                {COLORS.map((c) => <button key={c} type="button" aria-label={c} className={`swatch ${b.color === c ? "on" : ""}`} style={{ background: c }} onClick={() => sec.set({ color: c })} />)}
                <input type="color" value={b.color} onChange={(e) => sec.set({ color: e.target.value })} aria-label="Any colour" />
              </div>
            </Field>
            <Field label="Logo" hint="A square image works best. It is made small automatically.">
              <div className="row">
                <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { sec.set({ logo: await shrink(f) }); } catch (err) { ctx.toast((err as Error).message, true); } } }} />
                {b.logo && <button type="button" className="btn ghost small" onClick={() => sec.set({ logo: "" })}>Remove logo</button>}
              </div>
            </Field>
            <Field label="Where the button sits"><Seg value={b.position} options={[["left", "Bottom left"], ["right", "Bottom right"]]} onChange={(v) => sec.set({ position: v })} /></Field>
          </Card>
          <div className="preview" aria-label="Preview">
            <div className="pv-head" style={{ background: b.color, color: fg }}>{logo}<div><b>{b.assistant || "Assistant"}</b><div className="small" style={{ opacity: 0.8 }}>{b.business}</div></div></div>
            <div className="pv-body">
              <div className="pv-msg">{b.greeting}</div>
              {ctx.state.settings.rules.buttons.slice(0, 3).map((x) => <span key={x.id} className="pv-chip" style={{ color: b.color, borderColor: b.color }}>{x.label}</span>)}
            </div>
            <div style={{ textAlign: b.position === "left" ? "left" : "right" }}>
              <span className="pv-launch" style={{ background: b.color, color: fg }}>{logo}{b.launcher}</span>
            </div>
          </div>
        </div>
      </div>
      <SaveBar dirty={sec.dirty} saving={sec.saving} onSave={() => void sec.save()} onReset={sec.reset} />
    </>
  );
}

/* ---------- Website scan ---------- */

export function WebsiteTab({ ctx }: { ctx: Ctx }) {
  const k = ctx.state.knowledge;
  const [url, setUrl] = useState(ctx.state.settings.site.url || ctx.state.origin);
  const [busy, setBusy] = useState(false);
  const scan = async () => {
    setBusy(true);
    const r = await ctx.post("scan", { url });
    setBusy(false);
    ctx.toast(r.message || (r.ok ? "Done" : "Couldn’t scan"), !r.ok);
    if (r.ok) ctx.setState((s) => ({ ...s, knowledge: r.knowledge as KnowledgeSummary, settings: { ...s.settings, site: { url: s.settings.site.url || url } } }));
  };
  const saveUrl = async () => {
    const r = await ctx.post("settings", { section: "site", value: { url } });
    if (r.ok && r.settings) ctx.setState((s) => ({ ...s, settings: r.settings as Settings }));
  };
  return (
    <>
      <Card title="Read the website" hint="The assistant learns from the website’s own pages: menu, prices, hours, address, policies. Scan again whenever the website changes.">
        <Field label="Website address">
          <div className="row">
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => void saveUrl()} style={{ flex: 1, minWidth: 220 }} />
            <button type="button" className="btn" disabled={busy || !url} onClick={() => void scan()}>{busy ? "Reading the pages…" : k ? "Scan again" : "Scan website"}</button>
          </div>
        </Field>
      </Card>
      {k && (
        <Card title={`${k.pages.length} page${k.pages.length === 1 ? "" : "s"} read`} hint={`Last scan: ${when(k.at)}. Anything missing? Add it in Training.`}>
          <ul className="list">
            {k.pages.map((p) => (
              <li key={p.url}>
                <span style={{ flex: 1, minWidth: 0 }}><b>{p.title || p.url}</b><br /><a className="small" href={p.url} target="_blank" rel="noreferrer">{p.url}</a></span>
                <span className="muted small">{p.chars.toLocaleString()} characters</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/* ---------- Training ---------- */

function AnswerBox({ q, onSave, onSkip, skipLabel }: { q: string; onSave: (a: string) => Promise<void>; onSkip: () => void; skipLabel: string }) {
  const [a, setA] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="item">
      <div className="item-top"><b>{q}</b></div>
      <textarea rows={2} value={a} placeholder="Type the answer the assistant should give" onChange={(e) => setA(e.target.value)} />
      <div className="row" style={{ marginTop: 8 }}>
        <button type="button" className="btn small" disabled={!a.trim() || busy} onClick={async () => { setBusy(true); await onSave(a.trim()); setBusy(false); }}>Save answer</button>
        <button type="button" className="btn ghost small" onClick={onSkip}>{skipLabel}</button>
      </div>
    </div>
  );
}

export function TrainingTab({ ctx }: { ctx: Ctx }) {
  const sec = useSection(ctx, "training");
  const t = sec.draft;
  const [ideas, setIdeas] = useState<string[] | null>(null);
  const [ideaNote, setIdeaNote] = useState("");
  const [busy, setBusy] = useState(false);
  const unanswered = ctx.state.unanswered;

  const suggest = async () => {
    setBusy(true);
    const r = await ctx.post("suggest", {});
    setBusy(false);
    setIdeas((r.questions as string[]) ?? []);
    setIdeaNote(typeof r.message === "string" ? r.message : "");
  };
  /** Saves one new answer straight away (with anything else already changed here). */
  const addAnswer = async (q: string, a: string) => {
    const next = { ...t, qa: [...t.qa, { id: newId(), q, a }] };
    sec.setDraft(next);
    await sec.save(next);
  };
  const dismiss = async (q: string) => {
    const r = await ctx.post("unanswered", { q });
    if (r.ok) ctx.setState((s) => ({ ...s, unanswered: r.unanswered as Unanswered[] }));
  };
  const setQa = (i: number, patch: Partial<QA>) => sec.set({ qa: t.qa.map((x, n) => (n === i ? { ...x, ...patch } : x)) });

  return (
    <>
      <Card title="Questions the website doesn’t answer" hint="The AI reads the website and guesses what customers will ask that it doesn’t cover. Type the answers here." right={<button type="button" className="btn" disabled={busy} onClick={() => void suggest()}>{busy ? "Thinking…" : ideas ? "Suggest more" : "Suggest questions"}</button>}>
        {ideaNote && <p className="hint">{ideaNote}</p>}
        {ideas?.length === 0 && <p className="hint">No new questions. The website and your answers cover the basics.</p>}
        {ideas?.map((q) => <AnswerBox key={q} q={q} skipLabel="Skip" onSkip={() => setIdeas((l) => (l ?? []).filter((x) => x !== q))} onSave={async (a) => { await addAnswer(q, a); setIdeas((l) => (l ?? []).filter((x) => x !== q)); }} />)}
      </Card>

      {unanswered.length > 0 && (
        <Card title={`Asked in the chat, not answered (${unanswered.length})`} hint="Real visitors asked these and the assistant didn’t know. Answer them once and it will know next time.">
          {unanswered.map((u) => <AnswerBox key={u.q} q={u.q} skipLabel="Dismiss" onSkip={() => void dismiss(u.q)} onSave={async (a) => { await addAnswer(u.q, a); await dismiss(u.q); }} />)}
        </Card>
      )}

      <Card title={`Your answers (${t.qa.length})`} hint="These win over the website when both say something." right={<button type="button" className="btn ghost" onClick={() => sec.set({ qa: [...t.qa, { id: newId(), q: "", a: "" }] })}>+ Add a question</button>}>
        {t.qa.length === 0 && <p className="hint">None yet. Use “Suggest questions” above, or add your own.</p>}
        {t.qa.map((x, i) => (
          <div key={x.id} className="item">
            <div className="item-top">
              <input type="text" value={x.q} placeholder="Question" maxLength={300} onChange={(e) => setQa(i, { q: e.target.value })} />
              <button type="button" className="x" aria-label="Delete" onClick={() => sec.set({ qa: t.qa.filter((_, n) => n !== i) })}>×</button>
            </div>
            <textarea rows={2} value={x.a} placeholder="Answer" maxLength={2000} onChange={(e) => setQa(i, { a: e.target.value })} />
          </div>
        ))}
      </Card>

      <Card title="Facts" hint="Anything else the assistant should know, one fact per line. For example: “We sell Ethiopian Yirgacheffe and Colombian Huila beans, 250 g bags for £9.”">
        <textarea rows={7} value={t.facts} maxLength={8000} onChange={(e) => sec.set({ facts: e.target.value })} />
        <div style={{ height: 10 }} />
      </Card>
      <SaveBar dirty={sec.dirty} saving={sec.saving} onSave={() => void sec.save()} onReset={sec.reset} />
    </>
  );
}

/* ---------- Rules and tone ---------- */

export function RulesTab({ ctx }: { ctx: Ctx }) {
  const sec = useSection(ctx, "rules");
  const r = sec.draft;
  const setBtn = (i: number, patch: Partial<Settings["rules"]["buttons"][number]>) => sec.set({ buttons: r.buttons.map((b, n) => (n === i ? { ...b, ...patch } : b)) });
  const move = (i: number, d: number) => {
    const list = [...r.buttons];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    sec.set({ buttons: list });
  };
  return (
    <>
      <Card title="Tone">
        <Field label="How it sounds"><Seg value={r.tone} options={Object.entries(TONES) as [Settings["rules"]["tone"], string][]} onChange={(v) => sec.set({ tone: v })} /></Field>
        <Field label="Answer length"><Seg value={r.length} options={[["short", "Short (1–3 sentences)"], ["medium", "A bit longer"]]} onChange={(v) => sec.set({ length: v })} /></Field>
      </Card>
      <div className="two">
        <Card title="Always" hint="One rule per line. E.g. “Mention we roast our own beans.”">
          <textarea rows={5} value={r.always} maxLength={2000} onChange={(e) => sec.set({ always: e.target.value })} />
          <div style={{ height: 10 }} />
        </Card>
        <Card title="Never" hint="One rule per line. E.g. “Never promise a table: we don’t take reservations.”">
          <textarea rows={5} value={r.never} maxLength={2000} onChange={(e) => sec.set({ never: e.target.value })} />
          <div style={{ height: 10 }} />
        </Card>
      </div>
      <Card title="Hand over to a person when…" hint="The chat then offers a “Talk to a person” form; the message is emailed to the owner.">
        {Object.entries(HANDOFF).map(([k, label]) => (
          <label key={k} className="row" style={{ marginBottom: 8, fontSize: 14.5 }}>
            <input type="checkbox" checked={r.handoff.includes(k)} onChange={(e) => sec.set({ handoff: e.target.checked ? [...r.handoff, k] : r.handoff.filter((x) => x !== k) })} />
            {label}
          </label>
        ))}
        <Field label="Anything else?"><input type="text" value={r.handoffOther} maxLength={400} placeholder="e.g. wholesale or job enquiries" onChange={(e) => sec.set({ handoffOther: e.target.value })} /></Field>
      </Card>
      <Card title="Buttons under the greeting" hint="Up to 6 quick options. Booking buttons show only when booking is on." right={r.buttons.length < 6 ? <button type="button" className="btn ghost" onClick={() => sec.set({ buttons: [...r.buttons, { id: newId(), label: "", action: "ask", value: "" }] })}>+ Add a button</button> : null}>
        {r.buttons.map((b, i) => (
          <div key={b.id} className="item">
            <div className="item-top">
              <input type="text" value={b.label} maxLength={40} placeholder="Button text" onChange={(e) => setBtn(i, { label: e.target.value })} />
              <button type="button" className="x" aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="x" aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="x" aria-label="Delete" onClick={() => sec.set({ buttons: r.buttons.filter((_, n) => n !== i) })}>×</button>
            </div>
            <Seg value={b.action} options={Object.entries(ACTIONS) as [ButtonAction, string][]} onChange={(v) => setBtn(i, { action: v })} />
            {(b.action === "ask" || b.action === "link") && (
              <input type="text" style={{ marginTop: 8 }} value={b.value ?? ""} maxLength={300} placeholder={b.action === "ask" ? "The question it asks, e.g. What are your opening hours?" : "Page address, e.g. /menu or https://…"} onChange={(e) => setBtn(i, { value: e.target.value })} />
            )}
          </div>
        ))}
      </Card>
      <SaveBar dirty={sec.dirty} saving={sec.saving} onSave={() => void sec.save()} onReset={sec.reset} />
    </>
  );
}
