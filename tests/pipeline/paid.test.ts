import { describe, expect, it } from "vitest";
import { RunContext } from "../../src/lib/pipeline/context";
import { mergeCandidates } from "../../src/lib/pipeline/synthesize";
import { verifyAndScore } from "../../src/lib/pipeline/verify";
import { finalizeGuide } from "../../src/lib/pipeline/drafts";
import { isDeveloperAccessFee } from "../../src/lib/paid";
import type { ExtractedClaim, FetchedSource } from "../../src/lib/pipeline/types";
import { GUIDE_DRAFT, makeDeps, memStore } from "./helpers";

const mk = (url: string, tier: FetchedSource["tier"], text: string): FetchedSource => ({
  url, title: "t", tier, site: new URL(url).hostname, publishedAt: null, contentMd: text, status: 200,
});
const cost = (key: string, source: FetchedSource, quote: string): ExtractedClaim => ({
  source, claim: { key, section: "cost", statement: "Provider states a fee.", claimType: "estimate", quote, stance: "supports" },
});

function run(items: ExtractedClaim[], sources: FetchedSource[]) {
  const ctx = new RunContext("j", makeDeps({ store: memStore() }));
  const guide = finalizeGuide(GUIDE_DRAFT(items.map((i) => i.claim.key)) as never, "x", null);
  return verifyAndScore(ctx, mergeCandidates(items), guide, sources);
}

describe("paid requirements", () => {
  it("rejects a third-party consultancy selling OAuth setup", () => {
    const q = "A Salesforce security review costs $2,500 and we handle the whole assessment for you.";
    const s = mk("https://oauth-consultants.example.com/blog", "other", q);
    const r = run([cost("cost.security_assessment", s, q)], [s]);
    expect(r.claims).toHaveLength(0);
    expect(r.rejectedCost).toBe(1);
    expect(JSON.stringify(r.guide)).not.toContain("cost.security_assessment");
  });
  it("rejects end-user seat pricing, even on the official site", () => {
    const q = "The Pro plan costs $12 per seat per month, billed annually.";
    const s = mk("https://app.example.com/pricing", "official", q);
    const r = run([cost("cost.fees", s, q)], [s]);
    expect(r.claims).toHaveLength(0);
    expect(r.rejectedCost).toBe(1);
  });
  it("accepts an official security assessment fee (estimate stays Medium without an official verified quote cap)", () => {
    const q = "Apps requesting restricted scopes must pass a security assessment. The assessment fee is $4,500 per year.";
    const s = mk("https://developers.example.com/oauth/assessment", "official", `Intro.\n${q}\nMore.`);
    const r = run([cost("cost.security_assessment", s, q)], [s]);
    expect(r.claims).toHaveLength(1);
    expect(r.claims[0].section).toBe("cost");
    expect(r.claims[0].evidence[0].quoteVerified).toBe(true);
    expect(r.rejectedCost).toBe(0);
  });
  it("accepts a paid plan required for API access, marketplace and partner fees", () => {
    expect(isDeveloperAccessFee("API access is only available on the Enterprise plan.")).toBe(true);
    expect(isDeveloperAccessFee("Listing in the Marketplace requires a $99 annual fee.")).toBe(true);
    expect(isDeveloperAccessFee("The partner program costs $500 per year.")).toBe(true);
  });
  it("keeps only the accepted evidence on a mixed claim", () => {
    const q = "Apps must pass a security assessment; the assessment fee is $4,500.";
    const good = mk("https://developers.example.com/a", "official", q);
    const bad = mk("https://blog.example.net/a", "other", q);
    const r = run([cost("cost.security_assessment", good, q), cost("cost.security_assessment", bad, q)], [good, bad]);
    expect(r.claims).toHaveLength(1);
    expect(r.claims[0].evidence.map((e) => e.sourceUrl)).toEqual([good.url]);
  });
});
