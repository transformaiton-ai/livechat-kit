// Last updated: 2026-12-07 14:05 — Live Chat kit: per-visitor rate limits, held in memory (one server process).

const WINDOW_MS = 5 * 60_000;
const hits = new Map<string, number[]>();

export const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") ?? "local").split(",")[0].trim() || "local";

/** True when this visitor made more than `max` requests of this kind in the last 5 minutes. */
export function limited(req: Request, bucket: string, max: number): boolean {
  const key = `${bucket}:${ipOf(req)}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return recent.length > max;
}
