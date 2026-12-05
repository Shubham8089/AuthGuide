// Abuse and cost controls (specs §18). Decision logic is pure; storage goes through db.ts.
import { createHash } from "node:crypto";

export const LIMITS = {
  generatePerIpPerDay: 15,
  globalGeneratePerDay: 150,
  tailorPerIpPerDay: 30,
  feedbackPerIpPerDay: 60,
  jobBudgetUsd: 0.6,
} as const;

export type LimitKind = "generate" | "tailor" | "feedback";

export function hashIp(ip: string, salt: string | undefined = process.env.RATE_LIMIT_SALT): string {
  if (!salt) throw new Error("RATE_LIMIT_SALT is not set");
  return createHash("sha256").update(`${salt}:${ip.trim()}`).digest("hex");
}

/** UTC day string (YYYY-MM-DD). */
export function today(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Pick the client IP from forwarded headers (first hop of x-forwarded-for). */
export function clientIp(headers: { get(name: string): string | null }): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/** Rows for tailor use a prefixed ip_hash so they don't count against global generations. */
export const tailorKey = (ipHash: string) => `t:${ipHash}`;

/** Non-generate kinds use a "t:" prefix so they never count toward global generations. */
export const usageKey = (kind: LimitKind, h: string) =>
  kind === "generate" ? h : kind === "feedback" ? tailorKey(`f:${h}`) : tailorKey(h);

export interface LimitDecision {
  ok: boolean;
  reason: "ip" | "global" | null;
  message: string | null;
  remaining: number;
}

/** Pure decision: counts are the values BEFORE the pending action. */
export function evaluateLimits(args: { kind: LimitKind; ipCount: number; globalCount: number }): LimitDecision {
  const ipMax =
    args.kind === "generate" ? LIMITS.generatePerIpPerDay : args.kind === "feedback" ? LIMITS.feedbackPerIpPerDay : LIMITS.tailorPerIpPerDay;
  if (args.ipCount >= ipMax) {
    return {
      ok: false,
      reason: "ip",
      message: `Daily limit reached (${ipMax} per day). Try again tomorrow.`,
      remaining: 0,
    };
  }
  if (args.kind === "generate" && args.globalCount >= LIMITS.globalGeneratePerDay) {
    return {
      ok: false,
      reason: "global",
      message: "The daily generation capacity for this site has been reached. Try again tomorrow.",
      remaining: 0,
    };
  }
  return { ok: true, reason: null, message: null, remaining: ipMax - args.ipCount - 1 };
}

/** Read-only check (cache hits should call this, or nothing, and not consume). */
export async function checkRateLimit(ip: string, kind: LimitKind, now: Date = new Date()): Promise<LimitDecision> {
  const db = await import("./db");
  const day = today(now);
  const h = hashIp(ip);
  const key = usageKey(kind, h);
  const [ipCount, globalCount] = await Promise.all([
    db.getUsage(day, key),
    kind === "generate" ? db.getGlobalGenerations(day) : Promise.resolve(0),
  ]);
  return evaluateLimits({ kind, ipCount, globalCount });
}

/** Check and, if allowed, consume one unit. */
export async function consumeRateLimit(ip: string, kind: LimitKind, now: Date = new Date()): Promise<LimitDecision> {
  const decision = await checkRateLimit(ip, kind, now);
  if (!decision.ok) return decision;
  const db = await import("./db");
  const h = hashIp(ip);
  await db.bumpUsage(today(now), usageKey(kind, h));
  return decision;
}

// ---- Per-job LLM budget ($0.60 per run, specs §12/§18) ----

export class BudgetExceededError extends Error {
  constructor(public spentUsd: number, public limitUsd: number) {
    super(`Job budget exceeded: $${spentUsd.toFixed(4)} spent of $${limitUsd.toFixed(2)}`);
    this.name = "BudgetExceededError";
  }
}

const spent = new Map<string, number>();

export function recordJobCost(jobId: string, usd: number): number {
  const total = (spent.get(jobId) ?? 0) + usd;
  spent.set(jobId, total);
  return total;
}
export const jobSpent = (jobId: string): number => spent.get(jobId) ?? 0;
export const isOverBudget = (jobId: string, limit: number = LIMITS.jobBudgetUsd): boolean => jobSpent(jobId) >= limit;
export function assertWithinBudget(jobId: string, limit: number = LIMITS.jobBudgetUsd): void {
  const s = jobSpent(jobId);
  if (s >= limit) throw new BudgetExceededError(s, limit);
}
export const remainingBudget = (jobId: string, limit: number = LIMITS.jobBudgetUsd): number =>
  Math.max(0, limit - jobSpent(jobId));
export function clearJobBudget(jobId: string): void {
  spent.delete(jobId);
}
