import { describe, it, expect } from "vitest";
import { communityFlag, tally, aggregate, summaryText, type Counts } from "../src/lib/feedback";
import { evaluateLimits, LIMITS } from "../src/lib/ratelimit";

const c = (yes: number, somewhat: number, no: number): Counts => ({ yes, somewhat, no });

describe("communityFlag", () => {
  it("needs >=3 yes and >=75%", () => {
    expect(communityFlag(c(2, 0, 0))).toBeNull();
    expect(communityFlag(c(3, 0, 0))).toBe("community-confirmed");
    expect(communityFlag(c(9, 2, 1))).toBe("community-confirmed"); // 75%
    expect(communityFlag(c(8, 2, 2))).toBeNull(); // 66%
  });
  it("needs >=3 no and >=50%", () => {
    expect(communityFlag(c(0, 0, 2))).toBeNull();
    expect(communityFlag(c(0, 0, 3))).toBe("needs-recheck");
    expect(communityFlag(c(3, 0, 3))).toBe("needs-recheck");
    expect(communityFlag(c(4, 0, 3))).toBeNull();
    expect(communityFlag(c(0, 0, 0))).toBeNull();
  });
});

describe("tally / aggregate", () => {
  it("counts one vote per session, last wins", () => {
    expect(tally([{ answer: "no", sessionId: "a" }, { answer: "yes", sessionId: "a" }, { answer: "no", sessionId: "b" }])).toEqual(c(1, 0, 1));
  });
  it("splits overall, steps and claims", () => {
    const rows = [
      { answer: "yes" as const, session_id: "a", step_order: null, claim_key: null },
      { answer: "no" as const, session_id: "a", step_order: 2, claim_key: null },
      { answer: "yes" as const, session_id: "a", step_order: null, claim_key: "k1" },
    ];
    const a = aggregate(rows);
    expect(a.overall.yes).toBe(1);
    expect(a.steps["2"].no).toBe(1);
    expect(a.claims.k1.yes).toBe(1);
  });
  it("summary shows only at >=3 responses", () => {
    expect(summaryText(c(1, 1, 0))).toBeNull();
    expect(summaryText(c(9, 1, 2))).toBe("9 of 12 said it worked");
  });
});

describe("feedback rate limit", () => {
  it("60/day per IP", () => {
    expect(evaluateLimits({ kind: "feedback", ipCount: 59, globalCount: 0 }).ok).toBe(true);
    expect(evaluateLimits({ kind: "feedback", ipCount: LIMITS.feedbackPerIpPerDay, globalCount: 0 }).ok).toBe(false);
  });
});
