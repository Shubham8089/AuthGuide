// Per-run budget: 240 s wall clock and $0.60 LLM spend (specs §12).
export const MAX_MS = 240_000;
export const MAX_USD = 0.6;

export class BudgetExceeded extends Error {
  constructor(public reason: "time" | "cost") {
    super(reason === "time" ? "Time budget (240 s) exhausted" : "Cost budget ($0.60) exhausted");
    this.name = "BudgetExceeded";
  }
}

export class Budget {
  spent = 0;
  private start: number;
  constructor(
    private now: () => number = Date.now,
    public maxMs = MAX_MS,
    public maxUsd = MAX_USD,
  ) {
    this.start = now();
  }
  add(usd: number) { this.spent += usd; }
  get elapsedMs() { return this.now() - this.start; }
  get remainingMs() { return Math.max(0, this.maxMs - this.elapsedMs); }
  /** True once either hard cap is hit. */
  get exhausted() { return this.elapsedMs >= this.maxMs || this.spent >= this.maxUsd; }
  /** Optional phases (community) stop earlier so synthesis keeps headroom. */
  canStartOptional(reserveMs = 90_000, reserveUsd = 0.25): boolean {
    return this.remainingMs > reserveMs && this.maxUsd - this.spent > reserveUsd;
  }
  assertOk() {
    if (this.elapsedMs >= this.maxMs) throw new BudgetExceeded("time");
    if (this.spent >= this.maxUsd) throw new BudgetExceeded("cost");
  }
}
