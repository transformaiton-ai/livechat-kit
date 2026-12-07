// Last updated: 2026-12-07 14:05 — Live Chat kit: who may open Admin → Live Chat (the kit's own password, or the site's own admin sign-in).
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { livechatConfig } from "../config";

/**
 * The owner signs in with LIVECHAT_ADMIN_PASSWORD (hosting settings / .env.local). A signed cookie keeps them
 * signed in for 14 days. A site with its own admin sign-in can skip the password: see isSiteAdmin in config.ts.
 */

const COOKIE = "livechat_admin";
const DAYS = 14;

const secret = () => process.env.LIVECHAT_SECRET?.trim() ?? "";
const password = () => process.env.LIVECHAT_ADMIN_PASSWORD?.trim() ?? "";

/** What is missing from the hosting settings for the admin to work. */
export function setupIssues(): string[] {
  const out: string[] = [];
  if (secret().length < 16) out.push("LIVECHAT_SECRET");
  if (password().length < 8) out.push("LIVECHAT_ADMIN_PASSWORD");
  return out;
}

const sign = (payload: string) => createHmac("sha256", `livechat-admin:${secret()}`).update(payload).digest("base64url");
const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

export function checkPassword(given: string): boolean {
  const p = password();
  return p.length >= 8 && secret().length >= 16 && same(given, p);
}

/** The Set-Cookie value after a good password. Bound to the password, so changing it signs everyone out. */
export function sessionCookie(secure: boolean): string {
  const exp = Date.now() + DAYS * 86_400_000;
  const payload = `${exp}.${createHash("sha256").update(password()).digest("base64url").slice(0, 12)}`;
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure ? "; Secure" : ""}`;
}

export const signOutCookie = (secure: boolean) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;

function cookieOk(cookieHeader: string): boolean {
  if (setupIssues().length) return false;
  const raw = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];
  if (!raw) return false;
  const [exp, pw, sig] = raw.split(".");
  if (!exp || !pw || !sig) return false;
  if (!same(sig, sign(`${exp}.${pw}`))) return false;
  if (pw !== createHash("sha256").update(password()).digest("base64url").slice(0, 12)) return false;
  return Number(exp) > Date.now();
}

export async function isAdmin(headers: Headers): Promise<boolean> {
  if (cookieOk(headers.get("cookie") ?? "")) return true;
  try {
    return await livechatConfig.isSiteAdmin(headers);
  } catch {
    return false;
  }
}

/** Admin changes must come from this website's own pages (no other site can post them with the owner's cookie). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  try {
    return new URL(origin).host === host.split(",")[0].trim();
  } catch {
    return false;
  }
}
