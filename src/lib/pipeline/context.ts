import type { z } from "zod";
import { Budget, BudgetExceeded, HARD_MS } from "./budget";
import type { Deps, Step } from "./types";

/** Per-run context: deps + budget + event emitter + budget-aware LLM wrapper. */
export class RunContext {
  budget: Budget;
  notFound: string[] = [];
  /** Wall-clock ceiling for any single LLM call (ms since run start). */
  hardMs: number;
  constructor(public jobId: string, public deps: Deps, limits: { maxMs?: number; hardMs?: number } = {}) {
    this.budget = new Budget(deps.now, limits.maxMs);
    this.hardMs = limits.hardMs ?? HARD_MS;
  }

  async emit(step: Step, message: string, data?: unknown) {
    console.log(JSON.stringify({ evt: "pipeline", jobId: this.jobId, step, ms: this.budget.elapsedMs, cost: +this.budget.spent.toFixed(4) }));
    try { await this.deps.store.addJobEvent(this.jobId, step, message, data); }
    catch (e) { console.warn("addJobEvent failed", e instanceof Error ? e.message : e); }
  }

  /** Budget-checked JSON LLM call. Throws BudgetExceeded before calling if a cap is hit. */
  async llm<T>(opts: { model: "extract" | "synth"; system: string; user: string; schema: z.ZodType<T>; maxTokens: number; timeoutMs?: number }): Promise<T> {
    this.budget.assertOk();
    const left = this.hardMs - this.budget.elapsedMs;
    if (left < 3_000) throw new BudgetExceeded("time");
    const timeoutMs = Math.min(opts.timeoutMs ?? left, left);
    const { data, costUsd } = await this.deps.callJSON({ ...opts, timeoutMs, jobId: this.jobId });
    this.budget.add(costUsd);
    return data;
  }
}
