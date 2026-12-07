// Last updated: 2026-12-07 14:05 — Live Chat kit: calling Claude (key, model and spend caps from the admin), and counting what it costs.
import Anthropic from "@anthropic-ai/sdk";
import { modelInfo } from "../shared/models";
import { getSettings } from "./settings";
import { fingerprint, getSecret } from "./secrets";
import { store, update } from "./store";

/**
 * live        the AI answers
 * off         the owner chose "No AI" (fixed answers from the training)
 * paused      the owner paused it
 * no_key      no Anthropic key saved yet
 * key_refused Anthropic refused the saved key (stays off until a new key is saved)
 * cap         this month's or today's spend cap is reached (back on next month / tomorrow, or raise the cap)
 */
export type AiStatus = "live" | "off" | "paused" | "no_key" | "key_refused" | "cap";

export const STATUS_TEXT: Record<AiStatus, string> = {
  live: "On",
  off: "Off: fixed answers only",
  paused: "Paused",
  no_key: "No key saved yet",
  key_refused: "Anthropic refused the key: paste a new one",
  cap: "Spend cap reached",
};

type Bucket = { usd: number; calls: number; input: number; output: number };
const zero = (): Bucket => ({ usd: 0, calls: 0, input: 0, output: 0 });
const monthId = (d = new Date()) => `month-${d.toISOString().slice(0, 7)}`;
const dayId = (d = new Date()) => `day-${d.toISOString().slice(0, 10)}`;

export async function usageNow(): Promise<{ month: Bucket; today: Bucket }> {
  const [month, today] = await Promise.all([store.get<Bucket>("usage", monthId()).catch(() => null), store.get<Bucket>("usage", dayId()).catch(() => null)]);
  return { month: { ...zero(), ...(month ?? {}) }, today: { ...zero(), ...(today ?? {}) } };
}

async function addUsage(u: Bucket): Promise<void> {
  const add = (b: Bucket | null): Bucket => {
    const x = { ...zero(), ...(b ?? {}) };
    return { usd: Math.round((x.usd + u.usd) * 1e6) / 1e6, calls: x.calls + 1, input: x.input + u.input, output: x.output + u.output };
  };
  await Promise.all([update<Bucket>("usage", monthId(), add), update<Bucket>("usage", dayId(), add)]).catch((e) => console.error("[livechat] usage not recorded", e));
}

type Health = { fp: string; message: string; at: string };

export async function aiStatus(): Promise<AiStatus> {
  const s = await getSettings();
  if (s.ai.provider === "none") return "off";
  if (s.ai.paused) return "paused";
  const key = await getSecret("ANTHROPIC_API_KEY");
  if (!key) return "no_key";
  const h = await store.get<Health>("ai", "health").catch(() => null);
  if (h && h.fp === fingerprint(key)) return "key_refused";
  const { month, today } = await usageNow();
  if ((s.ai.monthlyUsd > 0 && month.usd >= s.ai.monthlyUsd) || (s.ai.dailyUsd > 0 && today.usd >= s.ai.dailyUsd)) return "cap";
  return "live";
}

const g = globalThis as { __livechatClient?: { fp: string; client: Anthropic } };
async function client(): Promise<{ client: Anthropic; fp: string }> {
  const key = await getSecret("ANTHROPIC_API_KEY");
  if (!key) throw new Error("No Anthropic key saved.");
  const fp = fingerprint(key);
  if (g.__livechatClient?.fp !== fp) g.__livechatClient = { fp, client: new Anthropic({ apiKey: key, authToken: null, maxRetries: 1, timeout: 60_000 }) };
  return { client: g.__livechatClient.client, fp };
}

export type Msg = { role: "user" | "assistant"; content: string };
export type TextJob = {
  /** the long part that rarely changes (instructions + knowledge): cached by Anthropic, so repeat questions cost ~10% */
  system: string;
  /** a short part that changes (today's date): after the cached part */
  extra?: string;
  messages: Msg[];
  maxTokens?: number;
};
export type TextResult = { text: string; refused: boolean; usd: number };

type ApiUsage = { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };

function cost(model: string, u: ApiUsage): Bucket {
  const m = modelInfo(model);
  const read = u.cache_read_input_tokens ?? 0;
  const write = u.cache_creation_input_tokens ?? 0;
  const usd = (u.input_tokens * m.input + write * m.input * 1.25 + read * m.cacheRead + u.output_tokens * m.output) / 1e6;
  return { usd, calls: 1, input: u.input_tokens + read + write, output: u.output_tokens };
}

/** Streams a reply. Throws when the AI can't be used (the caller then gives the fixed answer). */
export async function runText(job: TextJob, onText: (delta: string) => void, signal?: AbortSignal): Promise<TextResult> {
  const s = await getSettings();
  const model = modelInfo(s.ai.model).id;
  const { client: c, fp } = await client();
  // Sonnet and Opus can be declined by Anthropic's safety checks; "default" lets Anthropic finish on a fallback model.
  const extra = model === "claude-haiku-5-5" ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };
  const params = {
    model,
    max_tokens: job.maxTokens ?? 1500,
    output_config: { effort: "low" as const }, // a website chat: quick, short answers
    ...extra,
    system: [
      { type: "text" as const, text: job.system, cache_control: { type: "ephemeral" as const } },
      ...(job.extra ? [{ type: "text" as const, text: job.extra }] : []),
    ],
    messages: job.messages,
  };
  let text = "";
  try {
    const stream = c.beta.messages.stream(params as Parameters<typeof c.beta.messages.stream>[0], { signal });
    stream.on("text", (d) => {
      text += d;
      onText(d);
    });
    const message = await stream.finalMessage();
    const used = cost(message.model, message.usage);
    void addUsage(used);
    if (message.stop_reason === "refusal") return { text: "", refused: true, usd: used.usd };
    return { text: text.trim(), refused: false, usd: used.usd };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      await store.put("ai", "health", { fp, message: err.message.slice(0, 300), at: new Date().toISOString() } satisfies Health).catch(() => {});
    }
    throw err;
  }
}

/** Admin → AI → Test: one tiny call. */
export async function testAi(): Promise<{ ok: boolean; message: string }> {
  try {
    const key = await getSecret("ANTHROPIC_API_KEY");
    if (!key) return { ok: false, message: "Save the Anthropic key first." };
    await store.del("ai", "health").catch(() => {}); // a new try: forget an old refusal
    const r = await runText({ system: "You are testing a website chat. Reply with one short friendly sentence.", messages: [{ role: "user", content: "Say hello to the shop owner in under 12 words." }], maxTokens: 400 }, () => {});
    return { ok: true, message: r.text || "Connected." };
  } catch (err) {
    return { ok: false, message: explain(err) };
  }
}

export function explain(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "Anthropic refused the key (401). Paste a new key.";
  if (err instanceof Anthropic.PermissionDeniedError) return "The key isn't allowed to use this model (403).";
  if (err instanceof Anthropic.RateLimitError) return "Anthropic says too many requests (429). Try again in a minute.";
  if (err instanceof Anthropic.BadRequestError) return `Anthropic rejected the request: ${err.message.slice(0, 200)}`;
  if (err instanceof Anthropic.APIError) return `Anthropic error ${err.status ?? ""}: ${err.message.slice(0, 200)}`;
  return err instanceof Error ? err.message.slice(0, 300) : String(err);
}
