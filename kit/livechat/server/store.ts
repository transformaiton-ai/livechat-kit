// Last updated: 2026-12-07 14:05 — Live Chat kit: where everything is saved. Small JSON files by default; one Supabase table when it's set up.
import { promises as fs } from "fs";
import path from "path";

/**
 * Records are JSON objects saved by kind and id (e.g. "chats" / a session id, "settings" / "main").
 *
 *   files (default)  LIVECHAT_DATA_DIR, else .livechat-data/ in the site's folder. Fine on SiteGround and any
 *                    server that keeps its files. Not on Vercel or Netlify (they wipe files): use Supabase there.
 *   supabase         when LIVECHAT_STORAGE=supabase, or when SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and
 *                    SUPABASE_SERVICE_ROLE_KEY are both set. One table: see supabase/livechat.sql in the kit.
 *
 * Server only.
 */

export type StoreMode = "files" | "supabase";

const safe = (s: string) => {
  const v = s.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 120);
  if (!v || v.startsWith(".")) throw new Error(`Bad record name: ${s}`);
  return v;
};

const supa = () => {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return { url, key };
};

export function storeMode(): StoreMode {
  const wanted = (process.env.LIVECHAT_STORAGE || "").trim().toLowerCase();
  if (wanted === "files") return "files";
  const { url, key } = supa();
  if (wanted === "supabase") return "supabase";
  return url && key ? "supabase" : "files";
}

/* ---------- files ---------- */

const dataDir = () => path.resolve(process.env.LIVECHAT_DATA_DIR?.trim() || path.join(process.cwd(), ".livechat-data"));

async function fileGet<T>(kind: string, id: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(dataDir(), safe(kind), `${safe(id)}.json`), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

async function filePut(kind: string, id: string, data: unknown): Promise<void> {
  const dir = path.join(dataDir(), safe(kind));
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${safe(id)}.json`);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data), "utf8");
  try {
    await fs.rename(tmp, file); // whole file or nothing, so a crash never leaves half a record
  } catch {
    await fs.writeFile(file, JSON.stringify(data), "utf8"); // Windows can refuse while the file is being read
    await fs.rm(tmp, { force: true });
  }
}

async function fileList<T>(kind: string, limit: number): Promise<T[]> {
  const dir = path.join(dataDir(), safe(kind));
  let names: string[];
  try {
    names = (await fs.readdir(dir)).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const stats = await Promise.all(names.map(async (n) => ({ n, t: (await fs.stat(path.join(dir, n)).catch(() => null))?.mtimeMs ?? 0 })));
  stats.sort((a, b) => b.t - a.t);
  const out: T[] = [];
  for (const { n } of stats.slice(0, limit)) {
    try {
      out.push(JSON.parse(await fs.readFile(path.join(dir, n), "utf8")) as T);
    } catch {} // a file being written right now
  }
  return out;
}

async function fileDel(kind: string, id: string): Promise<void> {
  await fs.rm(path.join(dataDir(), safe(kind), `${safe(id)}.json`), { force: true });
}

/* ---------- Supabase (one table, through its REST API: no extra package) ---------- */

const TABLE = "livechat_records";

async function supaFetch(query: string, init: RequestInit = {}): Promise<Response> {
  const { url, key } = supa();
  if (!url || !key) throw new Error("Supabase is chosen but SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set.");
  const r = await fetch(`${url}/rest/v1/${TABLE}${query}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text().catch(() => "")).slice(0, 300)}`);
  return r;
}

const eq = (v: string) => `eq.${encodeURIComponent(v)}`;

async function supaGet<T>(kind: string, id: string): Promise<T | null> {
  const r = await supaFetch(`?kind=${eq(kind)}&id=${eq(id)}&select=data`);
  const rows = (await r.json()) as { data: T }[];
  return rows[0]?.data ?? null;
}

async function supaPut(kind: string, id: string, data: unknown): Promise<void> {
  await supaFetch(`?on_conflict=kind,id`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ kind, id, data, updated_at: new Date().toISOString() }),
  });
}

async function supaList<T>(kind: string, limit: number): Promise<T[]> {
  const r = await supaFetch(`?kind=${eq(kind)}&select=data&order=updated_at.desc&limit=${limit}`);
  return ((await r.json()) as { data: T }[]).map((x) => x.data);
}

async function supaDel(kind: string, id: string): Promise<void> {
  await supaFetch(`?kind=${eq(kind)}&id=${eq(id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}

/* ---------- the store ---------- */

export const store = {
  get: <T>(kind: string, id: string) => (storeMode() === "supabase" ? supaGet<T>(kind, id) : fileGet<T>(kind, id)),
  put: (kind: string, id: string, data: unknown) => (storeMode() === "supabase" ? supaPut(kind, id, data) : filePut(kind, id, data)),
  list: <T>(kind: string, limit = 100) => (storeMode() === "supabase" ? supaList<T>(kind, limit) : fileList<T>(kind, limit)),
  del: (kind: string, id: string) => (storeMode() === "supabase" ? supaDel(kind, id) : fileDel(kind, id)),
};

/** One change at a time per record (one server process), so two requests finishing together don't overwrite each other. */
const queues = new Map<string, Promise<unknown>>();
export function serial<T>(key: string, work: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.then(work, work);
  const tail = next.catch(() => {});
  queues.set(key, tail);
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key);
  });
  return next;
}

/** Read, change and save one record, with no other change to it in between (in this process). */
export function update<T>(kind: string, id: string, change: (current: T | null) => T | Promise<T>): Promise<T> {
  return serial(`${kind}/${id}`, async () => {
    const next = await change(await store.get<T>(kind, id));
    await store.put(kind, id, next);
    return next;
  });
}
