// Last updated: 2026-12-09 13:24 — Live Chat kit admin: the Admin → Live Chat screen (sign-in, set-up checklist, tabs).
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AiTab, BookingTab, BookingsTab, ChatsTab, EmailTab, InstallTab } from "./MoreTabs";
import { LookTab, RulesTab, TrainingTab, WebsiteTab } from "./SetupTabs";
import { CSS, call, type AdminState, type Ctx } from "./ui";

const TABS: [string, string][] = [
  ["look", "Look"],
  ["website", "Website scan"],
  ["training", "Training"],
  ["rules", "Rules & tone"],
  ["booking", "Booking"],
  ["ai", "AI & spend"],
  ["email", "Email"],
  ["install", "Install"],
  ["-", ""],
  ["chats", "Chats"],
  ["bookings", "Bookings"],
];

function SignIn({ setup, onDone }: { setup: string[]; onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (setup.length) {
    return (
      <div className="login card">
        <h2>Live Chat needs one more step</h2>
        <p className="hint">Add these to the website’s hosting settings (environment variables), then restart the site:</p>
        <ul>{setup.map((s) => <li key={s}><code>{s}</code>{s === "LIVECHAT_SECRET" ? ": a long random text (at least 32 characters)" : ": the password for this admin page (at least 8 characters)"}</li>)}</ul>
        <p className="hint">On your own computer they go in the file .env.local.</p>
      </div>
    );
  }
  return (
    <form className="login card" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await call("login", { password: pw }); setBusy(false); if (r.ok) onDone(); else setMsg(r.message || "Couldn’t sign in."); }}>
      <h2>Live Chat admin</h2>
      <p className="hint">Sign in with the admin password.</p>
      <label className="f"><span>Password</span><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></label>
      <button className="btn" type="submit" disabled={!pw || busy}>{busy ? "Signing in…" : "Sign in"}</button>
      {msg && <p className="pill bad" style={{ marginTop: 12 }}>{msg}</p>}
      <div style={{ height: 12 }} />
    </form>
  );
}

export function LiveChatAdmin() {
  const [state, setStateRaw] = useState<AdminState | null>(null);
  const [auth, setAuth] = useState<{ signIn: boolean; setup: string[] } | null>(null);
  const [tab, setTab] = useState("look");
  const [toastMsg, setToast] = useState<{ text: string; bad: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const r = await call("state");
    if (r.status === 401) return setAuth({ signIn: true, setup: (r.setup as string[]) ?? [] });
    if (r.status !== 200) return setAuth({ signIn: false, setup: [] });
    setAuth(null);
    setStateRaw(r as unknown as AdminState);
  }, []);

  useEffect(() => {
    void load();
    const h = location.hash.slice(1);
    if (TABS.some(([k]) => k === h)) setTab(h);
  }, [load]);

  const toast = useCallback((text: string, bad = false) => {
    setToast({ text, bad });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), bad ? 6000 : 2200);
  }, []);
  const go = useCallback((t: string) => {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
    window.scrollTo({ top: 0 });
  }, []);
  const setState = useCallback((f: (s: AdminState) => AdminState) => setStateRaw((s) => (s ? f(s) : s)), []);
  const get = useCallback(async (path: string) => {
    const r = await call(path);
    if (r.status === 401) setAuth({ signIn: true, setup: [] });
    return r;
  }, []);
  const post = useCallback(async (path: string, body: unknown = {}) => {
    const r = await call(path, body);
    if (r.status === 401) setAuth({ signIn: true, setup: [] });
    return r;
  }, []);

  if (auth?.signIn) return <div className="lck"><style>{CSS}</style><SignIn setup={auth.setup} onDone={() => void load()} /></div>;
  if (!state) return <div className="lck"><style>{CSS}</style><p className="muted">{auth ? "Couldn’t load the Live Chat settings. Reload the page to try again." : "Loading…"}</p></div>;

  const ctx: Ctx = { state, setState, get, post, toast, go };
  const s = state.settings;
  const checks: [string, string, boolean][] = [
    ["ai", "AI key", state.secrets.ANTHROPIC_API_KEY.set || s.ai.provider === "none"],
    ["website", "Website scanned", !!state.knowledge],
    ["training", "Training answers", s.training.qa.length > 0 || !!s.training.facts.trim()],
    ["booking", "Owner’s email", !!s.booking.leads.notify],
    ["email", "Email sending", state.emailReady],
  ];
  const Tab = { look: LookTab, website: WebsiteTab, training: TrainingTab, rules: RulesTab, booking: BookingTab, ai: AiTab, email: EmailTab, install: InstallTab, chats: ChatsTab, bookings: BookingsTab }[tab] ?? LookTab;

  return (
    <div className="lck" style={{ ["--a" as string]: s.brand.color }}>
      <style>{CSS}</style>
      <div className="top">
        <h1>Live Chat</h1>
        <span className={`pill ${state.ai.status === "live" ? "ok" : "warn"}`}>AI: {state.ai.text}</span>
        <span className="sp" />
        <a href="/" className="small">View the website ↗</a>
        <button type="button" className="btn ghost small" onClick={async () => { await call("logout", {}); setAuth({ signIn: true, setup: [] }); }}>Sign out</button>
      </div>
      <p className="sub">{s.brand.business ? `The website chat for ${s.brand.business}.` : "Set up the website chat: start with Look, then Website scan."}</p>
      <div className="checks">
        {checks.map(([t, label, ok]) => <button key={t} type="button" className={ok ? "ok" : ""} onClick={() => go(t)}>{ok ? "✓" : "○"} {label}</button>)}
      </div>
      <div className="grid">
        <nav aria-label="Live Chat sections">
          {TABS.map(([k, label]) => (k === "-" ? <hr key={k} /> : <button key={k} type="button" className={tab === k ? "on" : ""} onClick={() => go(k)}>{label}{k === "training" && state.unanswered.length ? ` (${state.unanswered.length})` : ""}</button>))}
        </nav>
        <div className="pane"><Tab key={tab} ctx={ctx} /></div>
      </div>
      {toastMsg && <div className={`toast ${toastMsg.bad ? "bad" : ""}`} role="status">{toastMsg.text}</div>}
    </div>
  );
}
