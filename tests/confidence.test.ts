import { describe, it, expect } from "vitest";
import { guideBreakdown, guideConfidence, scoreClaim, lowestConfidence, isFresh, threadKey, dropLevel } from "../src/lib/confidence";
import type { TClaim } from "../src/lib/schema";

type Ev = TClaim["evidence"][number];
const NOW = new Date("2026-12-05T00:00:00Z");

const ev = (o: Partial<Ev> = {}): Ev => ({
  sourceUrl: "https://docs.example.com/a",
  sourceTier: "official",
  quote: "some quote",
  quoteVerified: true,
  stance: "supports",
  sourceDate: null,
  ...o,
});
const claim = (evidence: Ev[], claimType: "hard_fact" | "estimate" = "hard_fact") => ({
  key: "k", section: "review" as const, statement: "s", claimType, evidence, conflict: false, tested: false,
});
const score = (evidence: Ev[], t: "hard_fact" | "estimate" = "hard_fact") => scoreClaim(claim(evidence, t), NOW);

describe("rubric levels", () => {
  it("High: verified official, fresh, no conflict", () => {
    const r = score([ev()]);
    expect(r.confidence).toBe("high");
    expect(r.conflict).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/docs\.example\.com/);
    expect(r.reasons.join(" ")).toMatch(/No conflicting/);
  });
  it("High: official with unknown date counts as fresh", () => {
    expect(score([ev({ sourceDate: null })]).confidence).toBe("high");
  });
  it("Medium: official, quote not verified", () => {
    expect(score([ev({ quoteVerified: false })]).confidence).toBe("medium");
  });
  it("Medium: official with null quote (inference)", () => {
    expect(score([ev({ quote: null, quoteVerified: false })]).confidence).toBe("medium");
  });
  it("Medium: verified official but stale (>24 months)", () => {
    expect(score([ev({ sourceDate: "2023-01-01" })]).confidence).toBe("medium");
  });
  it("High: official dated within 24 months", () => {
    expect(score([ev({ sourceDate: "2025-06-01" })]).confidence).toBe("high");
  });
  it("Medium: no official, 2 independent fresh verified community sources", () => {
    const r = score([
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a", sourceDate: "2026-01-01" }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://www.reddit.com/r/x/comments/abc/t", sourceDate: "2025-09-01" }),
    ]);
    expect(r.confidence).toBe("medium");
  });
  it("Low: two answers in the same thread count as one", () => {
    const r = score([
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a", sourceDate: "2026-01-01" }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a#answer-9", sourceDate: "2026-01-02" }),
    ]);
    expect(r.confidence).toBe("low");
  });
  it("Low: single community source", () => {
    expect(
      score([ev({ sourceTier: "provider_community", sourceUrl: "https://community.x.com/t/1", sourceDate: "2026-01-01" })]).confidence,
    ).toBe("low");
  });
  it("Low: community with unknown date is stale", () => {
    const r = score([
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a" }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/2/b" }),
    ]);
    expect(r.confidence).toBe("low");
  });
  it("Low: community with unverified quotes", () => {
    const r = score([
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a", sourceDate: "2026-01-01", quoteVerified: false }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/2/b", sourceDate: "2026-01-01", quoteVerified: false }),
    ]);
    expect(r.confidence).toBe("low");
  });
  it("Low: other tier only, even with many verified sources", () => {
    const r = score([
      ev({ sourceTier: "other", sourceUrl: "https://blog.a.com/1", sourceDate: "2026-01-01" }),
      ev({ sourceTier: "other", sourceUrl: "https://blog.b.com/2", sourceDate: "2026-01-01" }),
      ev({ sourceTier: "other", sourceUrl: "https://medium.com/3", sourceDate: "2026-01-01" }),
    ]);
    expect(r.confidence).toBe("low");
  });
  it("Unknown: no evidence", () => {
    const r = score([]);
    expect(r.confidence).toBe("unknown");
    expect(r.reasons[0]).toMatch(/No evidence/);
  });
});

describe("adjustments", () => {
  it("estimate capped at Medium without verified official statement", () => {
    const evs = [
      ev({ quoteVerified: false }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a", sourceDate: "2026-01-01" }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/2/b", sourceDate: "2026-01-01" }),
    ];
    // corroboration would give High, estimate cap pulls to Medium
    expect(score(evs, "estimate").confidence).toBe("medium");
    expect(score(evs, "hard_fact").confidence).toBe("high");
  });
  it("estimate stated by verified official source stays High", () => {
    expect(score([ev()], "estimate").confidence).toBe("high");
  });
  it("estimate with only community sources still max Medium", () => {
    const r = score(
      [
        ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a", sourceDate: "2026-01-01" }),
        ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/2/b", sourceDate: "2026-01-01" }),
      ],
      "estimate",
    );
    expect(r.confidence).toBe("medium");
  });
  it("official contradiction sets conflict and drops a level", () => {
    const r = score([ev(), ev({ stance: "contradicts", sourceUrl: "https://docs.example.com/b" })]);
    expect(r.conflict).toBe(true);
    // High rule requires no conflict -> Medium rule matches -> conflict drops to Low
    expect(r.confidence).toBe("low");
    expect(r.reasons.join(" ")).toMatch(/Conflict/);
  });
  it("one community contradiction is not a conflict", () => {
    const r = score([
      ev(),
      ev({ stance: "contradicts", sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/5/x", sourceDate: "2026-01-01" }),
    ]);
    expect(r.conflict).toBe(false);
    expect(r.confidence).toBe("high");
  });
  it("two independent community contradictions are a conflict", () => {
    const r = score([
      ev(),
      ev({ stance: "contradicts", sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/5/x", sourceDate: "2026-01-01" }),
      ev({ stance: "contradicts", sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/6/y", sourceDate: "2026-01-01" }),
    ]);
    expect(r.conflict).toBe(true);
    expect(r.confidence).toBe("low");
  });
  it("same-thread community contradictions count once (no conflict)", () => {
    const r = score([
      ev(),
      ev({ stance: "contradicts", sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/5/x", sourceDate: "2026-01-01" }),
      ev({ stance: "contradicts", sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/5/x#a2", sourceDate: "2026-01-01" }),
    ]);
    expect(r.conflict).toBe(false);
  });
  it("corroboration bonus: official Medium + 2 independent community -> High", () => {
    const r = score([
      ev({ quoteVerified: false }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a", sourceDate: "2026-01-01" }),
      ev({ sourceTier: "provider_community", sourceUrl: "https://community.x.com/t/9", sourceDate: "2026-02-01" }),
    ]);
    expect(r.confidence).toBe("high");
    expect(r.reasons.join(" ")).toMatch(/Corroborated/);
  });
  it("no corroboration bonus with only one community source", () => {
    const r = score([
      ev({ quoteVerified: false }),
      ev({ sourceTier: "dev_community", sourceUrl: "https://stackoverflow.com/questions/1/a", sourceDate: "2026-01-01" }),
    ]);
    expect(r.confidence).toBe("medium");
  });
  it("only contradicting evidence -> low with reason", () => {
    const r = score([ev({ stance: "contradicts" })]);
    expect(r.confidence).toBe("low");
    expect(r.conflict).toBe(true);
  });
  it("does not mutate input / returns tested-independent result", () => {
    const c = claim([ev()]);
    scoreClaim(c, NOW);
    expect(c.evidence).toHaveLength(1);
  });
});

describe("helpers", () => {
  it("lowestConfidence", () => {
    expect(lowestConfidence(["high", "medium", "high"])).toBe("medium");
    expect(lowestConfidence(["high", "unknown"])).toBe("unknown");
    expect(lowestConfidence(["high"])).toBe("high");
    expect(lowestConfidence([])).toBe("unknown");
  });
  it("dropLevel floors at unknown", () => {
    expect(dropLevel("high")).toBe("medium");
    expect(dropLevel("low")).toBe("unknown");
    expect(dropLevel("unknown")).toBe("unknown");
  });
  it("isFresh boundaries", () => {
    expect(isFresh({ sourceTier: "dev_community", sourceDate: null }, NOW)).toBe(false);
    expect(isFresh({ sourceTier: "official", sourceDate: null }, NOW)).toBe(true);
    expect(isFresh({ sourceTier: "official", sourceDate: "2024-12-06" }, NOW)).toBe(true);
    expect(isFresh({ sourceTier: "official", sourceDate: "2024-11-01" }, NOW)).toBe(false);
  });
  it("threadKey groups same thread", () => {
    expect(threadKey("https://stackoverflow.com/questions/12/foo#a")).toBe(threadKey("https://stackoverflow.com/q/12"));
    expect(threadKey("https://reddit.com/r/Foo/comments/abc/t/def")).toBe(threadKey("https://www.reddit.com/r/foo/comments/abc/other"));
    expect(threadKey("https://github.com/o/r/issues/4#issuecomment-1")).toBe("github.com/o/r/issues/4");
    expect(threadKey("https://a.com/x")).not.toBe(threadKey("https://a.com/y"));
  });
});

describe("guideConfidence (guide-level, not lowest-of)", () => {
  const mk = (h: number, m = 0, l = 0, u = 0) => [
    ...Array(h).fill({ confidence: "high" }), ...Array(m).fill({ confidence: "medium" }),
    ...Array(l).fill({ confidence: "low" }), ...Array(u).fill({ confidence: "unknown" }),
  ] as { confidence: "high" | "medium" | "low" | "unknown" }[];
  it("3 High -> High", () => expect(guideConfidence(mk(3))).toBe("high"));
  it("9 High + 1 Medium of 10 -> High", () => expect(guideConfidence(mk(9, 1))).toBe("high"));
  it("48 High + 1 Low of 49 (98%) -> High", () => expect(guideConfidence(mk(48, 0, 1))).toBe("high"));
  it("8 High + 2 Medium of 10 (score 90%) -> High", () => expect(guideConfidence(mk(8, 2))).toBe("high"));
  it("5 High + 5 Medium of 10 (score 75%) -> Medium", () => expect(guideConfidence(mk(5, 5))).toBe("medium"));
  it("one Low in 10 still High (90%)", () => expect(guideConfidence(mk(9, 0, 1))).toBe("high"));
  it("score = High + half Medium: High >=80%, Low <=40%, else Medium", () => {
    expect(guideConfidence(mk(4, 0, 3, 3))).toBe("low"); // score 40%
    expect(guideConfidence(mk(3, 0, 5, 2))).toBe("low"); // score 30%
    expect(guideConfidence(mk(5, 0, 3, 2))).toBe("medium"); // score 50%
    expect(guideConfidence(mk(7, 0, 3))).toBe("medium"); // score 70%
    expect(guideConfidence(mk(7, 2, 1))).toBe("high"); // score 80%
    expect(guideConfidence(mk(8, 0, 2))).toBe("high"); // score 80%
  });
  it("no cited claims -> Unknown", () => expect(guideConfidence([])).toBe("unknown"));
  it("breakdown counts and short reason", () => {
    const claims = [...mk(8), ...Array(2).fill({ confidence: "medium", claimType: "estimate" })];
    const b = guideBreakdown(claims);
    expect(b).toMatchObject({ high: 8, medium: 2, low: 0, unknown: 0 });
    expect(b.reason).toBe("8 of 10 claims High (80%); 2 estimates capped Medium");
    expect(guideBreakdown(mk(53, 5, 4, 2)).reason.split(/\s+/).length).toBeLessThanOrEqual(12);
    expect(guideBreakdown([]).reason).toBe("No cited claims");
  });
});
