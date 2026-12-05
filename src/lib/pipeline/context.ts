import type { z } from "zod";
import { Budget } from "./budget";
import type { Deps, Step } from "./types";

/** Per-run context: deps + budget + event emitter + budget-aware LLM wrapper. */
export class RunContext {
  budget: Budget;
  notFound: string[] = [];
  constructor(public jobId: string, public deps: Deps) {
    this.budget = new Budget(deps.now);
  }

  async emit(step: Step, message: string, data?: unknown) {
    console.log(JSON.stringify({ evt: "pipeline", jobId: this.jobId, step, ms: this.budget.elapsedMs, cost: +this.budget.spent.toFixed(4) }));
    try { await this.deps.store.addJobEvent(this.jobId, step, message, data); }
    catch (e) { console.warn("addJobEvent failed", e instanceof Error ? e.message : e); }
  }

  /** Budget-checked JSON LLM call. Throws BudgetExceeded before calling if a cap is hit. */
  async llm<T>(opts: { model: "extract" | "synth"; system: string; user: string; schema: z.ZodType<T>; maxTokens: number }): Promise<T> {
    this.budget.assertOk();
    const { data, costUsd } = await this.deps.callJSON({ ...opts, jobId: this.jobId });
    this.budget.add(costUsd);
    return data;
  }
}
