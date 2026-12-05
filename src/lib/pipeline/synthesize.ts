// Step 6: merge candidate claims in code, then one Sonnet call for guide + follow-ups; validate + retry once.
import { z } from "zod";
import { BudgetExceeded } from "./budget";
import type { RunContext } from "./context";
import { cleanArtifacts, finalizeGuide, GuideDraft } from "./drafts";
import { synthUser, SYNTH_SYSTEM } from "./prompts";
import type { TClaim, TFactBase, TGuide } from "../schema";
import { IntakeQuestion } from "./types";
import type { AppInfo, ExtractedClaim, FetchedSource, TIntakeQuestion } from "./types";
import { invalidClaimKeys, pruneClaimKeys } from "./util";

type Evidence = TClaim["evidence"][number];
type Merged = Omit<TClaim, "confidence" | "confidenceReasons">;

const TIER_RANK = { official: 0, provider_community: 1, dev_community: 2, other: 3 } as const;
const CORE_IDS = new Set(["capabilities", "data_handling", "audience", "account_type", "acts_as", "scale", "timeline", "existing"]);

export function normalizeKey(key: string, section: string): string {
  let k = key.trim().toLowerCase().replace(/[^a-z0-9._]+/g, "_").replace(/^_+|_+$/g, "");
  if (!k) k = "misc";
  if (/^(quickfacts|tested)\.[a-z0-9_]+$/.test(k)) return k; // code-generated keys keep their namespace
  if (!k.startsWith(section + ".")) k = `${section}.${k.replace(/^[a-z_]+\./, "")}`;
  return k;
}

/** Deterministic merge: same key -> one claim with multiple evidence. Evidence tiers/dates come from the fetched source, not the LLM. */
export function mergeCandidates(items: ExtractedClaim[]): Merged[] {
  const byKey = new Map<string, { best: ExtractedClaim; all: ExtractedClaim[] }>();
  for (const it of items) {
    const key = normalizeKey(it.claim.key, it.claim.section);
    const slot = byKey.get(key);
    if (!slot) byKey.set(key, { best: it, all: [it] });
    else {
      slot.all.push(it);
      if (TIER_RANK[it.source.tier] < TIER_RANK[slot.best.source.tier]) slot.best = it;
    }
  }
  const out: Merged[] = [];
  for (const [key, { best, all }] of byKey) {
    const seen = new Set<string>();
    const evidence: Evidence[] = [];
    for (const { claim, source } of all) {
      const quote = claim.quote ? claim.quote.trim().slice(0, 600) : null;
      const id = `${source.url}|${quote ?? ""}|${claim.stance}`;
      if (seen.has(id)) continue;
      seen.add(id);
      evidence.push({
        sourceUrl: source.url, sourceTier: source.tier, quote: quote || null, quoteVerified: false,
        stance: claim.stance, sourceDate: source.publishedAt,
      });
    }
    out.push({
      key, section: best.claim.section, statement: best.claim.statement.trim(), claimType: best.claim.claimType,
      evidence, conflict: false, tested: all.some((x) => x.tested === true),
    });
  }
  return out;
}

const SynthOut = z.object({
  authMethods: z.array(z.enum(["oauth2", "api_key", "personal_token", "service_account", "basic", "other"])).default([]),
  claimMerges: z.array(z.object({ into: z.string(), from: z.array(z.string()), statement: z.string().optional() })).default([]),
  conflicts: z.array(z.object({ key: z.string(), contradictingUrl: z.string() })).default([]),
  notFound: z.array(z.string()).default([]),
  guide: GuideDraft,
  followupQuestions: z.array(IntakeQuestion).default([]),
});

export function applyMerges(claims: Merged[], merges: z.infer<typeof SynthOut>["claimMerges"], conflicts: z.infer<typeof SynthOut>["conflicts"]): Merged[] {
  const map = new Map(claims.map((c) => [c.key, { ...c, evidence: [...c.evidence] }]));
  for (const m of merges) {
    const target = map.get(m.into);
    const sources = m.from.filter((k) => k !== m.into && map.has(k));
    if (!sources.length) continue;
    const base = target ?? { ...map.get(sources[0])!, key: m.into, evidence: [] as Evidence[] };
    for (const k of sources) {
      const s = map.get(k)!;
      for (const e of s.evidence) if (!base.evidence.some((x) => x.sourceUrl === e.sourceUrl && x.quote === e.quote)) base.evidence.push(e);
      map.delete(k);
    }
    if (m.statement) base.statement = m.statement;
    map.set(m.into, base);
  }
  for (const c of conflicts) {
    const claim = map.get(c.key);
    if (!claim) continue;
    for (const e of claim.evidence) if (e.sourceUrl === c.contradictingUrl) e.stance = "contradicts";
  }
  return [...map.values()];
}

export function sanitizeFollowups(qs: TIntakeQuestion[]): TIntakeQuestion[] {
  return qs
    .filter((q) => !CORE_IDS.has(q.id) && q.options.length >= 2)
    .slice(0, 3);
}

/** An API-key-only detection means api_key must be listed even if the model omitted it. */
function withAuthHint(methods: TFactBase["authMethods"], hint: AppInfo["authHint"]): TFactBase["authMethods"] {
  return hint === "api_key_only" && !methods.includes("api_key") ? [...methods, "api_key"] : methods;
}

export interface SynthResult {
  claims: Merged[];
  factBaseParts: Pick<TFactBase, "authMethods" | "notFound">;
  guide: TGuide;
  followups: TIntakeQuestion[];
  partial: boolean;
}

export async function synthesize(ctx: RunContext, app: AppInfo, extracted: ExtractedClaim[], _sources: FetchedSource[] = []): Promise<SynthResult> {
  const merged = mergeCandidates(extracted);
  if (merged.length === 0) return fallback(app, [], ctx.notFound, "No facts could be extracted from any source.");

  const asPrompt = (cs: Merged[]) => cs.map((c) => ({
    key: c.key, section: c.section, statement: c.statement, claimType: c.claimType,
    evidence: c.evidence.map((e) => ({ url: e.sourceUrl, tier: e.sourceTier, stance: e.stance, quote: e.quote })),
  }));
  const base = synthUser(app, asPrompt(merged), ctx.notFound);

  let out: z.infer<typeof SynthOut> | null = null;
  let claims = merged;
  let note = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await ctx.llm({
        model: "synth", system: SYNTH_SYSTEM, schema: SynthOut, maxTokens: 12_000,
        user: note ? `${base}\n\nYour previous attempt was rejected: ${note}\nOutput the full corrected JSON.` : base,
      });
      claims = applyMerges(merged, res.claimMerges, res.conflicts);
      const bad = invalidClaimKeys(res.guide, new Set(claims.map((c) => c.key)));
      if (bad.length && attempt === 0) { note = `claimKeys that do not exist: ${bad.slice(0, 15).join(", ")}. Use only keys from the claims list.`; out = res; continue; }
      out = res;
      break;
    } catch (e) {
      if (e instanceof BudgetExceeded || (e instanceof Error && e.name === "BudgetExceededError")) {
        return fallback(app, merged, ctx.notFound, "Run budget exhausted before synthesis completed; showing extracted facts only.");
      }
      if (attempt === 1) return fallback(app, merged, ctx.notFound, `Synthesis failed (${e instanceof Error ? e.message.slice(0, 120) : "error"}).`);
      note = e instanceof Error ? e.message.slice(0, 300) : "invalid output";
    }
  }
  if (!out) return fallback(app, merged, ctx.notFound, "Synthesis produced no output.");

  const valid = new Set(claims.map((c) => c.key));
  const draft = cleanArtifacts(pruneClaimKeys(out.guide, valid));
  const guide = finalizeGuide(draft, app.slug, null);
  const notFound = [...new Set([...ctx.notFound, ...out.notFound])];
  return {
    claims, guide, followups: sanitizeFollowups(out.followupQuestions),
    factBaseParts: { authMethods: withAuthHint(out.authMethods, app.authHint), notFound }, partial: false,
  };
}

/** Honest minimal output when synthesis is impossible: claims (maybe none) + a guide that says Unknown. */
export function fallback(app: AppInfo, claims: Merged[], notFound: string[], why: string): SynthResult {
  const nf = [...new Set([...notFound, why])];
  const guide = finalizeGuide(
    {
      verdict: {
        difficulty: "unknown", headline: "Unknown: not enough verified information",
        buildEffort: "Unknown", approvalWait: "Unknown",
        recommendation: `Not enough evidence on ${app.name}. Read its developer docs before committing.`,
        claimKeys: [],
      },
      whatChangesThis: [], steps: [],
      scopes: { recommended: [], avoid: [], claimKeys: [] },
      requirements: [], blockers: [], alternatives: [],
      agentHelp: { agentCanDo: [], youMustDo: ["Find and read the provider's official developer documentation", "Register the app in the provider's developer console"] },
      unknowns: nf,
    },
    app.slug, null,
  );
  return { claims, guide, followups: [], factBaseParts: { authMethods: [], notFound: nf }, partial: true };
}
