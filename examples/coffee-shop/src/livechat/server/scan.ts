// Last updated: 2026-12-07 14:05 — Live Chat kit: Admin → Website scan. Reads the client's own public pages and keeps their text as knowledge.
import { lookup } from "dns/promises";
import { isIP } from "net";
import type { Knowledge, KnowledgePage } from "../shared/types";
import { store } from "./store";

/**
 * Starts at the address the owner typed, follows links on the same website (and its sitemap.xml), and keeps each
 * page's readable text. At most 40 pages, 8 seconds each, 1.5 MB each. Only http/https; in production, never an
 * address inside the server's own network. The text is the website's, used by the AI as reference only.
 */

const MAX_PAGES = 40;
const PAGE_TEXT = 6000;
const SKIP = /\.(pdf|jpe?g|png|gif|webp|svg|ico|css|js|mjs|json|xml|zip|mp4|mp3|webm|woff2?|ttf|txt)$/i;

function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
}

async function allowed(u: URL): Promise<boolean> {
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.username || u.password) return false;
  if (process.env.NODE_ENV !== "production") return true; // on the owner's own computer, localhost is the site
  if (u.port && u.port !== "80" && u.port !== "443") return false;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return !privateIp(host);
  try {
    const found = await lookup(host, { all: true });
    return found.length > 0 && found.every((a) => !privateIp(a.address));
  } catch {
    return false;
  }
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", euro: "€", pound: "£" };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_, e: string) => {
    const k = e.toLowerCase();
    if (ENT[k]) return ENT[k];
    if (k[0] !== "#") return " ";
    const code = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : " ";
  });

/** Readable text of a page: headings, paragraphs and list items on their own lines; scripts, styles and menus left out. */
export function pageText(html: string, keepChrome: boolean): { title: string; text: string } {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const desc = decode(html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1] ?? "").trim();
  let body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  body = body.replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  if (!keepChrome) {
    const main = body.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1];
    body = main ?? body.replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, " ");
  }
  const text = decode(
    body
      .replace(/<(br|hr)\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|section|article|li|h[1-6]|tr|dd|dt|blockquote|address|figcaption|table|ul|ol)>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<(td|th)[^>]*>/gi, " | ")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l) => l && l !== "•" && l !== "|")
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  return { title, text: (desc && !text.includes(desc) ? `${desc}\n${text}` : text).slice(0, PAGE_TEXT) };
}

function links(html: string, base: URL): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(decode(m[1]), base);
      u.hash = "";
      if (u.origin === base.origin && !SKIP.test(u.pathname)) out.push(u.toString());
    } catch {}
  }
  return out;
}

async function get(url: string, hops = 0): Promise<{ url: string; html: string; type: string } | null> {
  const u = new URL(url);
  if (!(await allowed(u))) return null;
  const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "LiveChatKit-SiteScan/1.0", Accept: "text/html,application/xml;q=0.9,*/*;q=0.5" }, cache: "no-store" }).catch(() => null);
  if (!r) return null;
  if (r.status >= 300 && r.status < 400 && hops < 4) {
    const loc = r.headers.get("location");
    return loc ? get(new URL(loc, u).toString(), hops + 1) : null;
  }
  if (!r.ok) return null;
  const type = r.headers.get("content-type") ?? "";
  if (!/text\/html|xml/.test(type)) return null;
  const reader = r.body?.getReader();
  if (!reader) return null;
  const dec = new TextDecoder();
  let html = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += dec.decode(value, { stream: true });
    if (html.length > 1_500_000) {
      void reader.cancel();
      break;
    }
  }
  return { url: u.toString(), html, type };
}

export type ScanResult = { ok: boolean; message: string; knowledge?: Knowledge };

/** `skip`: paths never read (the admin, the chat's own API). */
export async function scanSite(start: string, skip: string[]): Promise<ScanResult> {
  let root: URL;
  try {
    root = new URL(/^https?:\/\//i.test(start) ? start : `https://${start}`);
  } catch {
    return { ok: false, message: "That isn't a website address." };
  }
  if (!(await allowed(root))) return { ok: false, message: "That address can't be read from this server." };
  const skipped = (u: string) => {
    const p = new URL(u).pathname;
    return skip.some((s) => p === s || p.startsWith(s.endsWith("/") ? s : `${s}/`)) || p.startsWith("/api/") || p.startsWith("/_next/");
  };

  const queue: string[] = [root.toString()];
  const seen = new Set<string>(queue);
  // The sitemap lists pages the menus may not link to.
  const sm = await get(new URL("/sitemap.xml", root).toString()).catch(() => null);
  if (sm && /<urlset|<sitemapindex/i.test(sm.html)) {
    for (const m of sm.html.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
      try {
        const u = new URL(decode(m[1]));
        if (u.origin === root.origin && !SKIP.test(u.pathname) && !seen.has(u.toString())) {
          seen.add(u.toString());
          queue.push(u.toString());
        }
      } catch {}
    }
  }

  const pages: KnowledgePage[] = [];
  const texts = new Set<string>();
  while (queue.length && pages.length < MAX_PAGES) {
    const batch = queue.splice(0, 4).filter((u) => !skipped(u));
    const got = await Promise.all(batch.map((u) => get(u).catch(() => null)));
    for (const g of got) {
      if (!g || !/text\/html/.test(g.type)) continue;
      const first = pages.length === 0; // the first page keeps its header and footer (address, phone, hours live there)
      const { title, text } = pageText(g.html, first);
      if (text.length > 40 && !texts.has(text)) {
        texts.add(text);
        pages.push({ url: g.url, title, text });
      }
      for (const l of links(g.html, new URL(g.url))) {
        if (!seen.has(l) && seen.size < 400) {
          seen.add(l);
          queue.push(l);
        }
      }
    }
  }
  if (!pages.length) return { ok: false, message: `Couldn't read any page at ${root.host}. Is the address right, and is the site online?` };
  const knowledge: Knowledge = { url: root.toString(), at: new Date().toISOString(), pages };
  await store.put("knowledge", "site", knowledge);
  return { ok: true, message: `Read ${pages.length} page${pages.length === 1 ? "" : "s"}.`, knowledge };
}

export const getKnowledge = () => store.get<Knowledge>("knowledge", "site").catch(() => null);
