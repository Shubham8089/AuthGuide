// Step 7: programmatic verification. No LLM. Sets quoteVerified, drops hallucinated sources, scores confidence.
import type { RunContext } from "./context";
import type { TClaim, TFactBase, TGuide } from "../schema";
import type { AppInfo, FetchedSource, TIntakeQuestion } from "./types";
import { isPaidRequirementEvidence } from "../paid";
import { applyGuideConfidences, normalizeUrl, pruneClaimKeys } from "./util";

type Merged = Omit<TClaim, "confidence" | "confidenceReasons">;

export interface VerifyResult {
  claims: TClaim[];
  guide: TGuide;
  quotesChecked: number;
  quotesVerified: number;
  droppedEvidence: number;
  /** cost claims removed because no official, developer-fee evidence backed them */
  rejectedCost: number;
}

export function verifyAndScore(ctx: RunContext, claims: Merged[], guide: TGuide, sources: FetchedSource[]): VerifyResult {
  const { verifyQuote, scoreClaim } = ctx.deps;
  const byUrl = new Map(sources.map((s) => [normalizeUrl(s.url), s]));
  let checked = 0, verified = 0, dropped = 0, rejectedCost = 0;

  const scored: TClaim[] = claims.flatMap((c): TClaim[] => {
    let evidence = c.evidence.flatMap((e) => {
      const src = byUrl.get(normalizeUrl(e.sourceUrl));
      if (!src) { dropped++; return []; } // hallucinated / unfetched URL guard
      let ok = false;
      if (e.quote) { checked++; ok = verifyQuote(e.quote, src.contentMd); if (ok) verified++; }
      return [{ ...e, sourceUrl: src.url, sourceTier: src.tier, quoteVerified: ok, sourceDate: e.sourceDate ?? src.publishedAt }];
    });
    // "Paid requirements": only official evidence about fees a developer must pay for OAuth/API access or approval.
    if (c.section === "cost") {
      evidence = evidence.filter(isPaidRequirementEvidence);
      if (evidence.length === 0) { rejectedCost++; return []; }
    }
    const base = { ...c, evidence };
    const s = scoreClaim(base);
    return [{ ...base, confidence: s.confidence, confidenceReasons: s.reasons, conflict: s.conflict }];
  });

  pruneClaimKeys(guide, new Set(scored.map((c) => c.key))); // guide must not cite rejected cost claims
  const finalGuide = applyGuideConfidences(guide, scored);
  return { claims: scored, guide: finalGuide, quotesChecked: checked, quotesVerified: verified, droppedEvidence: dropped, rejectedCost };
}

export async function persistResult(
  ctx: RunContext, app: AppInfo, r: VerifyResult, extras: { authMethods: TFactBase["authMethods"]; notFound: string[]; followups: TIntakeQuestion[]; sources: FetchedSource[] },
): Promise<TFactBase> {
  const used = new Set(r.claims.flatMap((c) => c.evidence.map((e) => normalizeUrl(e.sourceUrl))));
  const factBase: TFactBase = {
    app: { slug: app.slug, name: app.name, website: app.website, docsRoot: app.docsRoot, category: app.category, summary: app.summary },
    authMethods: extras.authMethods,
    claims: r.claims,
    sourcesUsed: extras.sources.filter((s) => used.has(normalizeUrl(s.url))).map((s) => ({ url: s.url, title: s.title, tier: s.tier })),
    notFound: extras.notFound,
    researchedAt: new Date().toISOString(),
  };
  await ctx.deps.store.replaceClaims(app.id, r.claims);
  await ctx.deps.store.upsertApp({
    slug: app.slug, name: app.name, website: app.website, docs_root: app.docsRoot, category: app.category, summary: app.summary,
    fact_base: factBase, default_guide: r.guide, followup_questions: extras.followups,
    overall_confidence: r.guide.verdict.confidence, status: "ready", last_researched_at: new Date().toISOString(),
  });
  return factBase;
}
