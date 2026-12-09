// Last updated: 2026-12-09 13:24 — Live Chat kit admin: shared pieces (calling the server, the section editor, small controls, styles).
"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { Section, SecretView, Settings, Unanswered } from "../shared/types";

export type Bucket = { usd: number; calls: number; input: number; output: number };
export type KnowledgeSummary = { url: string; at: string; pages: { url: string; title: string; chars: number }[] };
export type AdminState = {
  settings: Settings;
  secrets: SecretView;
  canSaveSecrets: boolean;
  knowledge: KnowledgeSummary | null;
  unanswered: Unanswered[];
  ai: { status: string; text: string; usage: { month: Bucket; today: Bucket } };
  emailReady: boolean;
  storage: "files" | "supabase";
  origin: string;
  adminPath: string;
};
export type Reply = { ok?: boolean; message?: string; signIn?: boolean; status: number } & Record<string, unknown>;

export type Ctx = {
  state: AdminState;
  setState: (f: (s: AdminState) => AdminState) => void;
  get: (path: string) => Promise<Reply>;
  post: (path: string, body?: unknown) => Promise<Reply>;
  toast: (text: string, bad?: boolean) => void;
  go: (tab: string) => void;
};

export const API = "/api/livechat/admin";

export async function call(path: string, body?: unknown): Promise<Reply> {
  try {
    const r = await fetch(`${API}/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ...j, status: r.status };
  } catch {
    return { ok: false, message: "Couldn’t reach the server. Check the connection and try again.", status: 0 };
  }
}

/** Edit one settings section: a draft, whether it changed, and save. The server checks and cleans what it saves. */
export function useSection<K extends Section>(ctx: Ctx, key: K) {
  const saved = ctx.state.settings[key];
  const [draft, setDraft] = useState<Settings[K]>(saved);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(saved), [saved]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const save = useCallback(
    async (value?: Settings[K]) => {
      setSaving(true);
      const r = await ctx.post("settings", { section: key, value: value ?? draft });
      setSaving(false);
      if (r.ok && r.settings) ctx.setState((s) => ({ ...s, settings: r.settings as Settings }));
      ctx.toast(r.ok ? "Saved" : r.message || "Not saved", !r.ok);
      return !!r.ok;
    },
    [ctx, key, draft],
  );
  const set = (patch: Partial<Settings[K]>) => setDraft((d) => ({ ...d, ...patch }));
  return { draft, set, setDraft, dirty, saving, save, reset: () => setDraft(saved) };
}

export function SaveBar({ dirty, saving, onSave, onReset }: { dirty: boolean; saving: boolean; onSave: () => void; onReset: () => void }) {
  if (!dirty && !saving) return null;
  return (
    <div className="savebar">
      <span>You have changes that aren’t saved.</span>
      <button type="button" className="btn ghost" onClick={onReset} disabled={saving}>Undo</button>
      <button type="button" className="btn" onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
    </div>
  );
}

export function Card({ title, hint, children, right }: { title: string; hint?: ReactNode; children?: ReactNode; right?: ReactNode }) {
  return (
    <section className="card">
      <div className="card-top">
        <div>
          <h2>{title}</h2>
          {hint && <p className="hint">{hint}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="f">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** A few options as buttons (no long dropdowns). */
export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value} className={v === value ? "on" : ""} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" className={`toggle ${on ? "on" : ""}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="knob" />
      {label}
    </button>
  );
}

export const when = (iso: string) => (iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
export const newId = () => Math.random().toString(36).slice(2, 10);

export const CSS = `
.lck{--a:#2563eb;max-width:1080px;margin:0 auto;padding:28px 16px 90px;font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#111827;text-align:left}
.lck *{box-sizing:border-box}
.lck h1{font-size:26px;line-height:1.2;margin:0;letter-spacing:-.01em}
.lck a{color:var(--a)}
.lck .top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.lck .top .sp{flex:1}
.lck .sub{color:#6b7280;margin:0 0 18px;font-size:14px}
.lck .pill{display:inline-block;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:#f3f4f6;color:#374151;white-space:nowrap}
.lck .pill.ok{background:#dcfce7;color:#166534}.lck .pill.warn{background:#fef3c7;color:#92400e}.lck .pill.bad{background:#fee2e2;color:#991b1b}
.lck .checks{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 18px}
.lck .checks button{all:unset;cursor:pointer;font-size:13px;font-weight:600;padding:6px 11px;border-radius:999px;border:1px solid #e5e7eb;background:#fff}
.lck .checks button.ok{border-color:#bbf7d0;background:#f0fdf4;color:#166534}
.lck .grid{display:grid;grid-template-columns:190px minmax(0,1fr);gap:22px;align-items:start}
.lck .pane{min-width:0;width:auto;max-width:none;margin:0;padding:0} /* a plain div, so the site's own CSS for main/section can't squeeze it */
.lck nav{display:flex;flex-direction:column;gap:2px;position:sticky;top:16px}
.lck nav button{all:unset;cursor:pointer;padding:9px 12px;border-radius:10px;font-weight:600;color:#374151;font-size:14.5px}
.lck nav button:hover{background:#f3f4f6}.lck nav button.on{background:#111827;color:#fff}
.lck nav hr{border:0;border-top:1px solid #e5e7eb;margin:6px 4px}
@media (max-width:780px){.lck .grid{grid-template-columns:1fr}.lck nav{flex-direction:row;overflow-x:auto;position:static;padding-bottom:4px}.lck nav button{white-space:nowrap}.lck nav hr{display:none}}
.lck .card{background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:18px 18px 8px;margin:0 0 14px}
.lck .card-top{display:flex;gap:12px;align-items:flex-start;justify-content:space-between}
.lck .card h2{font-size:17px;margin:0 0 2px}
.lck .hint{color:#6b7280;font-size:13.5px;margin:0 0 14px}
.lck label.f{display:block;margin:0 0 14px}
.lck label.f>span{display:block;font-weight:600;font-size:13.5px;margin-bottom:4px}
.lck label.f>small{display:block;color:#6b7280;font-size:12.5px;margin-top:4px}
.lck input[type=text],.lck input[type=email],.lck input[type=password],.lck input[type=url],.lck input[type=number],.lck input[type=time],.lck input[type=datetime-local],.lck select,.lck textarea{width:100%;padding:9px 11px;border:1px solid #d1d5db;border-radius:10px;font:inherit;font-size:14.5px;background:#fff;color:#111827;outline:none}
.lck input:focus,.lck select:focus,.lck textarea:focus{border-color:var(--a);box-shadow:0 0 0 3px rgba(37,99,235,.12)}
.lck textarea{resize:vertical;min-height:70px}
.lck .two{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
@media (max-width:600px){.lck .two{grid-template-columns:1fr}}
.lck .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.lck .seg{display:inline-flex;flex-wrap:wrap;border:1px solid #d1d5db;border-radius:10px;overflow:hidden;background:#fff}
.lck .seg button{all:unset;cursor:pointer;padding:7px 13px;font-size:14px;font-weight:600;color:#374151}
.lck .seg button+button{border-left:1px solid #e5e7eb}
.lck .seg button.on{background:var(--a);color:#fff}
.lck .btn{display:inline-flex;align-items:center;gap:6px;border:0;border-radius:10px;padding:9px 15px;background:var(--a);color:#fff;font:inherit;font-weight:700;font-size:14px;cursor:pointer}
.lck .btn:disabled{opacity:.45;cursor:default}
.lck .btn.ghost{background:#fff;color:#111827;border:1px solid #d1d5db}
.lck .btn.danger{background:#fff;color:#b91c1c;border:1px solid #fecaca}
.lck .btn.small{padding:5px 10px;font-size:13px}
.lck .x{all:unset;cursor:pointer;color:#9ca3af;font-size:18px;padding:0 6px}.lck .x:hover{color:#b91c1c}
.lck .toggle{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:9px;font-weight:600;font-size:14px;margin:0 0 12px}
.lck .toggle .knob{width:38px;height:22px;border-radius:999px;background:#d1d5db;position:relative;transition:background .15s}
.lck .toggle .knob:after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}
.lck .toggle.on .knob{background:var(--a)}.lck .toggle.on .knob:after{left:19px}
.lck .item{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:0 0 10px;background:#fafafa}
.lck .item-top{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.lck .item-top b{flex:1}
.lck .list{list-style:none;margin:0 0 12px;padding:0}
.lck .list li{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid #f3f4f6;font-size:14px}
.lck .list li:first-child{border-top:0}
.lck .muted{color:#6b7280}.lck .small{font-size:13px}
.lck .swatch{width:30px;height:30px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #d1d5db;cursor:pointer;padding:0}
.lck .swatch.on{box-shadow:0 0 0 2px #111827}
.lck .days{display:grid;grid-template-columns:120px 1fr;gap:6px 12px;align-items:center;margin-bottom:14px}
.lck .days .hrs{display:flex;gap:6px;align-items:center}.lck .days .hrs input{width:120px}
.lck code,.lck pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}
.lck pre{background:#0f172a;color:#e2e8f0;padding:12px 14px;border-radius:10px;overflow-x:auto;white-space:pre-wrap;word-break:break-all}
.lck .savebar{position:sticky;bottom:14px;z-index:5;display:flex;gap:8px;align-items:center;padding:10px 12px;margin:10px 0;background:#111827;color:#fff;border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.2)}
.lck .savebar span{flex:1;font-size:14px}
.lck .toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:50;padding:10px 16px;border-radius:12px;background:#111827;color:#fff;font-weight:600;font-size:14px;box-shadow:0 12px 30px rgba(0,0,0,.25)}
.lck .toast.bad{background:#b91c1c}
.lck .preview{border:1px dashed #d1d5db;border-radius:16px;padding:14px;background:#f8fafc}
.lck .pv-head{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px 14px 0 0}
.lck .pv-logo{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#fff;overflow:hidden;font-weight:800;flex:none}
.lck .pv-logo img{width:100%;height:100%;object-fit:cover}
.lck .pv-body{background:#fff;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 14px 14px;padding:12px}
.lck .pv-msg{background:#f3f4f6;border-radius:14px;padding:8px 11px;font-size:14px;white-space:pre-wrap}
.lck .pv-chip{display:inline-block;margin:8px 6px 0 0;padding:5px 11px;border-radius:999px;border:1px solid;font-size:13px;font-weight:600}
.lck .pv-launch{display:inline-flex;align-items:center;gap:8px;margin-top:12px;padding:6px 16px 6px 6px;border-radius:999px;font-weight:700;box-shadow:0 8px 20px rgba(0,0,0,.15)}
.lck .model{display:block;width:100%;text-align:left;border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:0 0 8px;background:#fff;cursor:pointer;font:inherit}
.lck .model.on{border-color:var(--a);box-shadow:0 0 0 2px rgba(37,99,235,.15)}
.lck .chatlog{max-height:520px;overflow-y:auto;padding:4px}
.lck .bub{max-width:85%;margin:0 0 8px;padding:8px 11px;border-radius:14px;font-size:14px;white-space:pre-wrap}
.lck .bub.ai{background:#f3f4f6}.lck .bub.me{background:#dbeafe;margin-left:auto}
.lck .login{max-width:380px;margin:60px auto}
`;
