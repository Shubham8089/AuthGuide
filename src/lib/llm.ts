// Anthropic wrapper: model ids from env, JSON output validated with zod (one retry), cost tracking.
import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { assertWithinBudget, recordJobCost } from "./ratelimit";

export type ModelRole = "extract" | "synth";

export function modelId(role: ModelRole): string {
  return role === "extract"
    ? process.env.MODEL_EXTRACT || "claude-haiku-5-5"
    : process.env.MODEL_SYNTH || "claude-sonnet-5-5";
}

// USD per million tokens. Matched by family keyword in the model id; override via env if prices change.
const PRICING: { match: RegExp; in: number; out: number }[] = [
  { match: /haiku/i, in: 1, out: 5 },
  { match: /sonnet/i, in: 3, out: 15 },
  { match: /opus/i, in: 15, out: 75 },
];

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICING.find((x) => x.match.test(model)) ?? PRICING[1];
  return (inputTokens * p.in + outputTokens * p.out) / 1_000_000;
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
    client = new Anthropic({ apiKey });
  }
  return client;
}

/** Extract a JSON value from model text (handles code fences and surrounding prose). */
export function extractJson(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    /* fall through */
  }
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      /* fall through */
    }
  }
  const start = t.search(/[{[]/);
  if (start !== -1) {
    const open = t[start];
    const close = open === "{" ? "}" : "]";
    const end = t.lastIndexOf(close);
    if (end > start) return JSON.parse(t.slice(start, end + 1));
  }
  throw new Error("No JSON found in model output");
}

interface CallOpts<T> {
  model: ModelRole;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens: number;
  /** Total wall-clock cap for the call, including its one internal retry. */
  timeoutMs?: number;
  jobId?: string;
}

export async function callJSON<T>(opts: CallOpts<T>): Promise<{ data: T; costUsd: number }> {
  const model = modelId(opts.model);
  const started = Date.now();
  let costUsd = 0;
  let lastError = "";
  const system =
    opts.system + "\n\nRespond with a single valid JSON value only. No prose, no markdown fences.";

  for (let attempt = 0; attempt < 2; attempt++) {
    if (opts.jobId) assertWithinBudget(opts.jobId);
    const user =
      attempt === 0
        ? opts.user
        : `${opts.user}\n\nYour previous reply was invalid: ${lastError}\nReturn corrected JSON only.`;
    let reqOpts: { timeout: number; maxRetries: number } | undefined;
    if (opts.timeoutMs) {
      const left = opts.timeoutMs - (Date.now() - started);
      if (left < 2_000) throw new Error(`LLM call timed out after ${Math.round(opts.timeoutMs / 1000)}s`);
      reqOpts = { timeout: left, maxRetries: 0 };
    }
    const res = await getClient().messages.create(
      { model, max_tokens: opts.maxTokens, system, messages: [{ role: "user", content: user }] },
      reqOpts,
    );
    const cost = estimateCostUsd(model, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0);
    costUsd += cost;
    if (opts.jobId) recordJobCost(opts.jobId, cost);

    const text = res.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    try {
      const parsed = extractJson(text);
      const result = opts.schema.safeParse(parsed);
      if (result.success) {
        console.log(
          JSON.stringify({ evt: "llm", jobId: opts.jobId, model, ms: Date.now() - started, attempt, costUsd }),
        );
        return { data: result.data, costUsd };
      }
      lastError = result.error.issues
        .slice(0, 10)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("; ");
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    if (res.stop_reason === "max_tokens") lastError += " (output was truncated; be more concise)";
  }
  throw new Error(`LLM output failed validation after retry: ${lastError}`);
}
