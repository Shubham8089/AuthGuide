import { describe, expect, it } from "vitest";
import { RunContext } from "../../src/lib/pipeline/context";
import { applyMerges, mergeCandidates, normalizeKey, sanitizeFollowups, synthesize } from "../../src/lib/pipeline/synthesize";
import { verifyAndScore } from "../../src/lib/pipeline/verify";
import { tailorGuide, TailorError } from "../../src/lib/pipeline/tailor";
import type { AppInfo, ExtractedClaim, FetchedSource } from "../../src/lib/pipeline/types";
import { fakeCallJSON, GUIDE_DRAFT, kind, makeDeps, memStore } from "./helpers";

const app: AppInfo = { id: "id-attio", slug: "attio", name: "Attio", website: "https://attio.com", docsRoot: "https://docs.attio.com", category: "CRM", summary: "CRM", officialDomains: [], communityDomain: null };
const page = "Unpublished apps can be installed in up to 25 workspaces. We aim to complete all reviews within 1 week.";
const src = (over: Partial<FetchedSource> = {}): FetchedSource => ({ url: "https://docs.attio.com/share/private-invites", title: "t", tier: "official", site: "docs.attio.com", publishedAt: null, contentMd: page, status: 200, ...over });
const ec = (key: string, quote: string | null, source = src(), stance: "supports" | "contradicts" = "supports"): ExtractedClaim => ({
  source, claim: { key, section: key.split(".")[0] as any, statement: "Up to 25 workspaces", claimType: "hard_fact", quote, stance },
});

describe("merge", () => {
  it("normalizes keys and merges same-key evidence, taking tier from the source", () => {
    expect(normalizeKey("Unpublished Install Cap", "limits")).toBe("limits.unpublished_install_cap");
    const merged = mergeCandidates([
      ec("limits.cap", "up to 25 workspaces"),
      ec("limits.cap", "up to 25 workspaces", src({ url: "https://stackoverflow.com/q/1", tier: "dev_community" })),
      ec("limits.cap", "up to 25 workspaces"), // duplicate evidence
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].evidence).toHaveLength(2);
    expect(merged[0].evidence.every((e) => e.quoteVerified === false)).toBe(true);
    expect(merged[0].statement).toBeTruthy();
  });
  it("applies LLM merges and conflicts", () => {
    const m = mergeCandidates([ec("limits.a", "x"), ec("limits.b", "y", src({ url: "https://docs.attio.com/o" }))]);
    const out = applyMerges(m, [{ into: "limits.a", from: ["limits.b"] }], [{ key: "limits.a", contradictingUrl: "https://docs.attio.com/o" }]);
    expect(out).toHaveLength(1);
    expect(out[0].evidence.find((e) => e.sourceUrl.endsWith("/o"))!.stance).toBe("contradicts");
  });
  it("caps follow-ups at 3 and drops core ids", () => {
    const q = (id: string) => ({ id, question: "?", type: "single" as const, why: "w", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] });
    expect(sanitizeFollowups([q("audience"), q("a"), q("b"), q("c"), q("d")]).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
});

describe("synthesize", () => {
  const extracted = [ec("limits.cap", "up to 25 workspaces"), ec("timeline.wait", "within 1 week")];
  it("retries once when the guide cites missing claim keys", async () => {
    const calls: any[] = [];
    let n = 0;
    const deps = makeDeps({
      store: memStore(),
      callJSON: fakeCallJSON(() => {
        n++;
        const keys = n === 1 ? ["nope.missing"] : ["limits.cap", "timeline.wait"];
        return { authMethods: ["oauth2"], notFound: ["cost"], guide: GUIDE_DRAFT(keys), followupQuestions: [] };
      }, 0.001, calls),
    });
    const r = await synthesize(new RunContext("j", deps), app, extracted, [src()]);
    expect(n).toBe(2);
    expect(calls[1].user).toContain("do not exist");
    expect(r.partial).toBe(false);
    expect(r.guide.verdict.claimKeys).toEqual(["limits.cap"]);
    expect(r.guide.verdict.confidence).toBe("unknown"); // code-owned, set later in verify
  });
  it("prunes invalid keys if the retry is still wrong, and falls back honestly with no facts", async () => {
    const deps = makeDeps({ store: memStore(), callJSON: fakeCallJSON(() => ({ guide: GUIDE_DRAFT(["bad.key", "bad.two"]) })) });
    const r = await synthesize(new RunContext("j", deps), app, extracted, [src()]);
    expect(r.guide.verdict.claimKeys).toEqual([]);
    const empty = await synthesize(new RunContext("j", deps), app, [], []);
    expect(empty.partial).toBe(true);
    expect(empty.guide.verdict.difficulty).toBe("unknown");
    expect(empty.factBaseParts.notFound.length).toBeGreaterThan(0);
  });
  it("ignores LLM-supplied confidence fields (schema strips them)", async () => {
    const draft: any = GUIDE_DRAFT(["limits.cap", "timeline.wait"]);
    draft.verdict.confidence = "high";
    draft.alternatives[0].confidence = "high";
    const deps = makeDeps({ store: memStore(), callJSON: fakeCallJSON(() => ({ guide: draft })) });
    const r = await synthesize(new RunContext("j", deps), app, extracted, [src()]);
    expect(r.guide.verdict.confidence).toBe("unknown");
  });
});

describe("verify", () => {
  it("verifies quotes in code, drops unfetched sources, scores confidence", async () => {
    const deps = makeDeps({ store: memStore() });
    const claims = mergeCandidates([
      ec("limits.cap", "up to 25 workspaces"),                       // verified, official -> high
      ec("timeline.wait", "completed in 3 days"),                     // fabricated quote -> not verified
      ec("gotchas.fees", "free", src({ url: "https://evil.example/made-up" })), // never fetched -> dropped
    ]);
    const guide = (await synthesize(new RunContext("j", makeDeps({ store: memStore(), callJSON: fakeCallJSON(() => ({ guide: GUIDE_DRAFT(["limits.cap", "timeline.wait"]) })) })), app, [ec("limits.cap", "x"), ec("timeline.wait", "y")], [src()])).guide;
    const r = verifyAndScore(new RunContext("j", deps), claims, guide, [src()]);
    const by = Object.fromEntries(r.claims.map((c) => [c.key, c]));
    expect(by["limits.cap"].evidence[0].quoteVerified).toBe(true);
    expect(by["limits.cap"].confidence).toBe("high");
    expect(by["timeline.wait"].evidence[0].quoteVerified).toBe(false);
    expect(by["timeline.wait"].confidence).not.toBe("high");
    expect(by["gotchas.fees"].evidence).toHaveLength(0);
    expect(by["gotchas.fees"].confidence).toBe("unknown");
    expect(r.droppedEvidence).toBe(1);
    expect(r.quotesChecked).toBe(2);
    expect(r.quotesVerified).toBe(1);
    // guide cites limits.cap (High) + timeline.wait (not High): 50% High -> Medium; alternative cites only timeline.wait
    expect(r.guide.verdict.confidence).toBe("medium");
    expect(r.guide.verdict.confidenceBreakdown).toMatchObject({ high: 1, medium: 1, low: 0, unknown: 0 });
    expect(r.guide.verdict.confidenceBreakdown!.reason.split(" ").length).toBeLessThanOrEqual(12);
    expect(r.guide.alternatives[0].confidence).not.toBe("high");
  });
});

describe("tailorGuide", () => {
  async function seeded() {
    const store = memStore();
    const deps0 = makeDeps({ store, callJSON: fakeCallJSON(() => ({ guide: GUIDE_DRAFT(["limits.cap", "timeline.wait"]) })) });
    const claims = mergeCandidates([ec("limits.cap", "up to 25 workspaces"), ec("timeline.wait", "within 1 week")]);
    const synth = await synthesize(new RunContext("j", deps0), app, [ec("limits.cap", "x"), ec("timeline.wait", "y")], [src()]);
    const v = verifyAndScore(new RunContext("j", deps0), claims, synth.guide, [src()]);
    store.mem.apps.set("attio", { id: "id-attio", slug: "attio", name: "Attio", status: "ready", default_guide: v.guide,
      fact_base: { app: { slug: "attio", name: "Attio", website: null, docsRoot: null, category: null, summary: "" }, authMethods: [], claims: v.claims, sourcesUsed: [], notFound: [], researchedAt: "" } } as any);
    return store;
  }

  it("tailors, validates keys, recomputes confidence, retries once on bad keys", async () => {
    const store = await seeded();
    let n = 0;
    const calls: any[] = [];
    const deps = makeDeps({ store, callJSON: fakeCallJSON(({ system }) => {
      expect(kind(system)).toBe("tailor");
      n++;
      return GUIDE_DRAFT(n === 1 ? ["invented.key"] : ["limits.cap", "timeline.wait"]);
    }, 0.002, calls) });
    const { guide } = await tailorGuide("attio", { audience: "few_named_customers", capabilities: ["read", "webhooks_realtime"] }, deps);
    expect(n).toBe(2);
    expect(calls[1].user).toContain("do not exist");
    expect(guide.intake).toEqual({ audience: "few_named_customers", capabilities: ["read", "webhooks_realtime"] });
    expect(guide.verdict.confidence).toBe("high"); // guideConfidence over cited stored claims, not from LLM
    expect(guide.artifacts).toEqual([]); // drafted materials only on demand
    expect(calls[0].user).not.toContain("quote"); // no evidence quotes sent to the tailor model
  });

  it("throws after a second invalid attempt, and for unknown apps", async () => {
    const store = await seeded();
    const deps = makeDeps({ store, callJSON: fakeCallJSON(() => GUIDE_DRAFT(["invented.key"])) });
    await expect(tailorGuide("attio", {}, deps)).rejects.toBeInstanceOf(TailorError);
    await expect(tailorGuide("nope", {}, deps)).rejects.toMatchObject({ code: "not_found" });
  });

  it("never returns artifacts; agentCanDo links keep only valid ids", async () => {
    const store = await seeded();
    const d: any = GUIDE_DRAFT(["limits.cap"]);
        d.agentHelp.agentCanDo.push({ task: "x", artifactId: "malware" });
    const deps = makeDeps({ store, callJSON: fakeCallJSON(() => d) });
    const { guide } = await tailorGuide("attio", {}, deps);
    expect(guide.artifacts).toEqual([]);
    expect(guide.agentHelp.agentCanDo.map((t) => t.artifactId)).toEqual(["precheck", null]);
  });
});
