// Last updated: 2026-12-07 14:05 — Live Chat kit: keys the owner pastes in the admin (AI key, email passwords), encrypted at rest.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { SECRET_NAMES, type SecretName, type SecretView } from "../shared/types";
import { store, update } from "./store";

/**
 * Each value is encrypted (AES-256-GCM) with a key made from LIVECHAT_SECRET, which lives only in the hosting
 * settings (and .env.local on a computer), never in the saved data: a copy of the data alone can't reveal the keys.
 * Values never go back to the browser; the admin sees the last 4 characters. Server only.
 */

type Sealed = { iv: string; tag: string; data: string; last4: string; at: string };
type Rec = Partial<Record<SecretName, Sealed>>;

export class SecretError extends Error {}

const cipherKey = (): Buffer | null => {
  const base = process.env.LIVECHAT_SECRET?.trim();
  return base && base.length >= 16 ? createHash("sha256").update(`livechat-kit:${base}`).digest() : null;
};
export const canSaveSecrets = () => !!cipherKey();

function seal(value: string): Omit<Sealed, "last4" | "at"> {
  const key = cipherKey();
  if (!key) throw new SecretError("LIVECHAT_SECRET is missing (or shorter than 16 characters) in the hosting settings, so keys can't be saved safely.");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(value, "utf8"), c.final()]);
  return { iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
}

function open(s: Sealed): string | null {
  try {
    const key = cipherKey();
    if (!key) return null;
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(s.iv, "base64"));
    d.setAuthTag(Buffer.from(s.tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(s.data, "base64")), d.final()]).toString("utf8");
  } catch {
    return null; // LIVECHAT_SECRET changed since it was saved: paste the key again
  }
}

let cache: { at: number; rec: Rec } | null = null;
const read = async (): Promise<Rec> => {
  if (cache && Date.now() - cache.at < 5000) return cache.rec;
  const rec = (await store.get<Rec>("secrets", "main")) ?? {};
  cache = { at: Date.now(), rec };
  return rec;
};

export async function getSecret(name: SecretName): Promise<string> {
  const s = (await read().catch(() => ({}) as Rec))[name];
  return (s && open(s)) || "";
}

export async function secretsView(): Promise<SecretView> {
  const rec = await read().catch(() => ({}) as Rec);
  const out = {} as SecretView;
  for (const n of SECRET_NAMES) {
    const s = rec[n];
    const ok = !!s && open(s) !== null;
    out[n] = { set: ok, last4: ok ? s!.last4 : "", at: ok ? s!.at : "" };
  }
  return out;
}

function checkShape(name: SecretName, v: string) {
  if (/\s/.test(v)) throw new SecretError("There's a space or line break in it. Copy it again.");
  if (name === "ANTHROPIC_API_KEY" && !v.startsWith("sk-ant-")) throw new SecretError("That doesn't look like an Anthropic key (they start with sk-ant-).");
  if (name === "RESEND_API_KEY" && !v.startsWith("re_")) throw new SecretError("That doesn't look like a Resend key (they start with re_).");
}

export async function saveSecret(name: SecretName, raw: string): Promise<void> {
  if (!SECRET_NAMES.includes(name)) throw new SecretError("Unknown key.");
  const v = raw.trim();
  if (!v || v.length > 600) throw new SecretError("Paste the value first.");
  if (name !== "SMTP_PASSWORD") checkShape(name, v);
  const sealed: Sealed = { ...seal(v), last4: v.slice(-4), at: new Date().toISOString() };
  await update<Rec>("secrets", "main", (rec) => ({ ...(rec ?? {}), [name]: sealed }));
  cache = null;
}

export async function removeSecret(name: SecretName): Promise<void> {
  if (!SECRET_NAMES.includes(name)) throw new SecretError("Unknown key.");
  await update<Rec>("secrets", "main", (rec) => {
    const next = { ...(rec ?? {}) };
    delete next[name];
    return next;
  });
  cache = null;
}

/** A short fingerprint of a key (not the key), to notice when it has been changed. */
export const fingerprint = (v: string) => createHash("sha256").update(v).digest("hex").slice(0, 10);
