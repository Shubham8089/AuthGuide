import { describe, expect, it } from "vitest";
import { applyGuideConfidences, applyQuickFactTrust } from "../../src/lib/pipeline/util";
import { emptyQuickFacts } from "../../src/lib/pipeline/drafts";
import type { TClaim } from "../../src/lib/schema";

type Ev = TClaim["evidence"][number];
const ev = (o: Partial<Ev>): Ev => ({ sourceUrl: "https://docs.x.com/a", sourceTier: "official", quote: "q", quoteVerified: true, stance: "supports", sourceDate: null, ...o });
const claim = (key: string, evidence: Ev[], confidence: TClaim["confidence"] = "high"): TClaim => ({
  key, section: "auth_methods", statement: "s", claimType: "hard_fact", confidence, confidenceReasons: [], evidence, conflict: false, tested: false,
});
const fact = (answer: "yes" | "no" | "unknown", keys: string[]) => ({ answer, note: "Stated in docs", claimKeys: keys });
const guideWith = (qf: Partial<ReturnType<typeof emptyQuickFacts>>) => ({
  verdict: { claimKeys: [] as string[], confidence: "unknown" as const }, alternatives: [] as never[], quickFacts: { ...emptyQuickFacts(), ...qf },
});

describe("quickFacts trust", () => {
  it("keeps yes/no backed by a verified official quote and sets confidence", () => {
    const g = guideWith({ oauth: fact("yes", ["auth_methods.oauth2"]), apiKey: fact("no", ["auth_methods.api_key"]) });
    applyGuideConfidences(g as never, [claim("auth_methods.oauth2", [ev({})]), claim("auth_methods.api_key", [ev({})], "medium")]);
    expect(g.quickFacts.oauth).toMatchObject({ answer: "yes", confidence: "high" });
    expect(g.quickFacts.apiKey.answer).toBe("no");
  });
  it("downgrades with no cited claims, unknown keys, unverified quote, or non-supporting evidence", () => {
    const claims = [
      claim("a.unverified", [ev({ quoteVerified: false })]),
      claim("a.contra", [ev({ stance: "contradicts" })]),
      claim("a.other", [ev({ sourceTier: "other" })]),
    ];
    const g = guideWith({
      oauth: fact("yes", []), apiKey: fact("yes", ["missing.key"]), sandbox: fact("no", ["a.unverified"]),
      freeSignup: fact("yes", ["a.contra"]), reviewRequired: fact("no", ["a.other"]),
    });
    applyQuickFactTrust(g as never, claims);
    const { selfServeSignup, freeTier, ...checked } = g.quickFacts;
    for (const f of Object.values(checked)) expect(f).toMatchObject({ answer: "unknown", note: "Not verified", confidence: "unknown" });
    for (const f of [selfServeSignup, freeTier]) expect(f).toMatchObject({ answer: "unknown", note: "None found in docs", confidence: "unknown" });
  });
  it("accepts >=2 independent community sources but not two answers in one thread", () => {
    const so = (u: string) => ev({ sourceTier: "dev_community", sourceUrl: u });
    const two = claim("c.two", [so("https://stackoverflow.com/questions/1/a"), so("https://reddit.com/r/x/comments/abc/t")], "medium");
    const same = claim("c.same", [so("https://stackoverflow.com/questions/2/a"), so("https://stackoverflow.com/a/2")], "low");
    const g = guideWith({ sandbox: fact("yes", ["c.two"]), oauth: fact("yes", ["c.same"]) });
    applyQuickFactTrust(g as never, [two, same]);
    expect(g.quickFacts.sandbox).toMatchObject({ answer: "yes", confidence: "medium" });
    expect(g.quickFacts.oauth.answer).toBe("unknown");
  });
  it("is idempotent and tolerates guides without quickFacts", () => {
    const g = guideWith({ oauth: fact("yes", ["k.a"]) });
    const cs = [claim("k.a", [ev({})])];
    applyQuickFactTrust(g as never, cs);
    const once = JSON.stringify(g.quickFacts);
    applyQuickFactTrust(g as never, cs);
    expect(JSON.stringify(g.quickFacts)).toBe(once);
    expect(() => applyQuickFactTrust({} as never, cs)).not.toThrow();
  });
});
