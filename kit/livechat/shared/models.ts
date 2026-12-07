// Last updated: 2026-12-07 14:05 — Live Chat kit: the Claude models the admin can choose from, with prices. Shared by browser and server.

export type ModelInfo = {
  id: string;
  label: string;
  /** USD per million tokens */
  input: number;
  output: number;
  /** USD per million tokens read from the prompt cache */
  cacheRead: number;
  note: string;
};

/** Anthropic's prices (Dec 2026). The cheapest suitable one is the default. */
export const MODELS: ModelInfo[] = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", input: 0.1, output: 0.5, cacheRead: 0.01, note: "Cheapest and fastest. Plenty for a website chat." },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", input: 2, output: 10, cacheRead: 0.1, note: "Better writing. About 20 times the cost of Haiku." },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", input: 4, output: 20, cacheRead: 0.2, note: "Most capable. About 40 times the cost of Haiku." },
];
export const DEFAULT_MODEL = "claude-haiku-5-5";
export const modelInfo = (id: string) => MODELS.find((m) => m.id === id) ?? MODELS[0];

/** A rough cost of 1,000 answers (the instructions are mostly read from the cache). */
export const per1000 = (m: ModelInfo) => (m.input * 0.004 + m.output * 0.0003) * 1000;

export const fmtUsd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? `$${n.toFixed(4)}` : n < 1 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`);
