// Last updated: 2026-12-07 14:05 — Live Chat kit: time-zone arithmetic without a library (opening hours are in the business's time zone).

const fmts = new Map<string, Intl.DateTimeFormat>();
const fmt = (tz: string) => {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short" });
    fmts.set(tz, f);
  }
  return f;
};

export function isTimeZone(tz: string): boolean {
  try {
    fmt(tz);
    return true;
  } catch {
    return false;
  }
}

export const safeTz = (tz: unknown, fallback = "UTC") => (typeof tz === "string" && tz.length < 60 && isTimeZone(tz) ? tz : fallback);

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** The wall-clock parts of an instant in a time zone. */
export function partsIn(ms: number, tz: string) {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second, wd: WD[p.weekday] ?? 0, date: `${p.year}-${p.month}-${p.day}` };
}

/** How far the time zone is ahead of UTC at that instant, in ms. */
function offset(ms: number, tz: string): number {
  const p = partsIn(ms, tz);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** "2026-12-08" + "09:30" in Europe/London → the UTC instant (ms). Handles daylight saving. */
export function zonedToUtc(date: string, hhmm: string, tz: string): number {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const o1 = offset(guess, tz);
  let utc = guess - o1;
  const o2 = offset(utc, tz);
  if (o2 !== o1) utc = guess - o2;
  return utc;
}

/** The calendar date n days after `date` ("YYYY-MM-DD"). */
export function addDays(date: string, n: number): string {
  const [y, mo, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10);
}

/** "Tue 8 Dec, 9:30" in that time zone. */
export function label(ms: number, tz: string): string {
  return new Date(ms).toLocaleString("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
