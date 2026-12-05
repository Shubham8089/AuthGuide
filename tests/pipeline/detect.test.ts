import { describe, expect, it } from "vitest";
import { detectQuickFactClaims } from "../../src/lib/pipeline/detect";
import { mergeCandidates, normalizeKey } from "../../src/lib/pipeline/synthesize";
import { verifyQuote } from "../../src/lib/quotes";
import { applyQuickFactTrust } from "../../src/lib/pipeline/util";
import { emptyQuickFacts } from "../../src/lib/pipeline/drafts";
import type { FetchedSource } from "../../src/lib/pipeline/types";
import type { TClaim } from "../../src/lib/schema";

const page = (url: string, text: string, tier: FetchedSource["tier"] = "official"): FetchedSource => ({
  url, title: "t", tier, site: "x.com", publishedAt: null, contentMd: text, status: 200,
});

describe("quick fact detection", () => {
  const home = page("https://x.com/", "# X\nBuild faster.\n[Get started](https://x.com/signup) with our free plan today, no credit card needed.\nTry the developer sandbox to test calls.\n");
  it("finds sign-up, free tier and sandbox with exact quotes", () => {
    const out = detectQuickFactClaims([home], verifyQuote);
    const keys = out.map((c) => c.claim.key).sort();
    expect(keys).toEqual(["quickfacts.free_tier", "quickfacts.sandbox", "quickfacts.signup"]);
    for (const c of out) expect(home.contentMd.includes(c.claim.quote!)).toBe(true);
  });
  it("ignores non-official pages, negations and finds nothing on empty text", () => {
    expect(detectQuickFactClaims([page("https://reddit.com/r/a", "Try the sandbox", "dev_community")], verifyQuote)).toEqual([]);
    expect(detectQuickFactClaims([page("https://x.com/d", "There is no sandbox available.")], verifyQuote)).toEqual([]);
    expect(detectQuickFactClaims([page("https://x.com/d", "Nothing relevant here.")], verifyQuote)).toEqual([]);
  });
  it("QA and UAT are case-sensitive", () => {
    expect(detectQuickFactClaims([page("https://x.com/a", "We run qa checks nightly.")], verifyQuote)).toEqual([]);
    expect(detectQuickFactClaims([page("https://x.com/a", "Use the UAT tenant for integration tests.")], verifyQuote)).toHaveLength(1);
  });
  it("keeps the quickfacts.* namespace through merge and key normalization", () => {
    expect(normalizeKey("quickfacts.free_tier", "registration")).toBe("quickfacts.free_tier");
    const merged = mergeCandidates(detectQuickFactClaims([home], verifyQuote));
    expect(merged.map((c) => c.key).sort()).toEqual(["quickfacts.free_tier", "quickfacts.sandbox", "quickfacts.signup"]);
  });
  it("turns verified hits into Yes and misses into 'None found in docs'", () => {
    const merged = mergeCandidates(detectQuickFactClaims([home], verifyQuote));
    const claims: TClaim[] = merged.filter((c) => c.key !== "quickfacts.sandbox").map((c) => ({
      ...c, confidence: "high", confidenceReasons: [],
      evidence: c.evidence.map((e) => ({ ...e, quoteVerified: true })),
    }));
    const g = { quickFacts: emptyQuickFacts() };
    applyQuickFactTrust(g as never, claims);
    expect(g.quickFacts.selfServeSignup).toMatchObject({ answer: "yes", claimKeys: ["quickfacts.signup"] });
    expect(g.quickFacts.freeTier?.answer).toBe("yes");
    expect(g.quickFacts.sandbox).toMatchObject({ answer: "unknown", note: "None found in docs" });
  });
  describe("strong vs weak", () => {
    const keysOf = (t: string) => detectQuickFactClaims([page("https://x.com/p", t)], verifyQuote).map((c) => c.claim.key).sort();
    it("Jira-like vague quotes are weak, not strong", () => {
      expect(keysOf("Admins can run a test environment of the workflow for their team.")).toEqual(["quickfacts.sandbox_weak"]);
      expect(keysOf("Our staging process keeps releases safe.")).toEqual(["quickfacts.sandbox_weak"]);
      expect(keysOf("Developer console pages are public.")).toEqual(["quickfacts.signup_weak"]);
      expect(keysOf("Contact sales to sign up for an enterprise plan.")).toEqual(["quickfacts.signup_weak"]);
      expect(keysOf("You can register your interest below.")).toEqual(["quickfacts.signup_weak"]);
    });
    it("strong quotes are claimed under the main key only", () => {
      expect(keysOf("Use the sandbox to try the API.")).toEqual(["quickfacts.sandbox"]);
      expect(keysOf("Use the test environment for API and OAuth calls.")).toEqual(["quickfacts.sandbox"]);
      expect(keysOf("Run the UAT tenant for developer integration tests.")).toEqual(["quickfacts.sandbox"]);
      expect(keysOf("Sign up for a free developer account.")).toEqual(["quickfacts.signup"]);
      expect(keysOf("Create an app in the developer console to get a client ID.")).toEqual(["quickfacts.signup"]);
      expect(keysOf("Register for an account to get API keys.")).toEqual(["quickfacts.signup"]);
    });
    it("a strong hit on any page suppresses the weak claim", () => {
      const out = detectQuickFactClaims([page("https://x.com/a", "A test environment for staff."), page("https://x.com/b", "Try the sandbox.")], verifyQuote);
      expect(out.map((c) => c.claim.key)).toEqual(["quickfacts.sandbox"]);
    });
    it("weak hits yield Unknown 'Mentioned only; unclear'; strong verified yield Yes", () => {
      const toClaims = (t: string): TClaim[] => mergeCandidates(detectQuickFactClaims([page("https://x.com/p", t)], verifyQuote)).map((c) => ({
        ...c, confidence: "high", confidenceReasons: [], evidence: c.evidence.map((e) => ({ ...e, quoteVerified: true })),
      }));
      const weak = { quickFacts: emptyQuickFacts() };
      applyQuickFactTrust(weak as never, toClaims("Admins can run a test environment.\nDeveloper console pages are public."));
      expect(weak.quickFacts.sandbox).toMatchObject({ answer: "unknown", note: "Mentioned only; unclear", claimKeys: [] });
      expect(weak.quickFacts.selfServeSignup).toMatchObject({ answer: "unknown", note: "Mentioned only; unclear" });
      const strong = { quickFacts: emptyQuickFacts() };
      applyQuickFactTrust(strong as never, toClaims("Sign up to get API keys.\nUse the sandbox."));
      expect(strong.quickFacts.selfServeSignup?.answer).toBe("yes");
      expect(strong.quickFacts.sandbox.answer).toBe("yes");
      const none = { quickFacts: emptyQuickFacts() };
      applyQuickFactTrust(none as never, []);
      expect(none.quickFacts.sandbox).toMatchObject({ answer: "unknown", note: "None found in docs" });
    });
  });
});
