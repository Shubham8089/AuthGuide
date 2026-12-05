// LLM-facing guide shape: same as Guide but WITHOUT fields that code owns (confidence, appSlug, intake, generatedAt).
import { z } from "zod";
import { Alternative, Guide, QuickFactsDraft, QUICK_FACT_KEYS } from "../schema";
import type { TGuide } from "../schema";
import { RunContext } from "./context";
import { defaultDeps } from "./deps";
import { ARTIFACT_IDS, ARTIFACT_TITLES, DRAFT_SYSTEM, draftUser } from "./prompts";
import type { ArtifactId } from "./prompts";
import type { Deps } from "./types";
import { collectClaimKeys } from "./util";

const AltDraft = Alternative.omit({ confidence: true });

// Drafted materials (artifacts) are NOT generated with the guide: they are produced on demand by generateDraft().
export const GuideDraft = Guide.omit({ appSlug: true, intake: true, generatedAt: true, verdict: true, alternatives: true, artifacts: true, quickFacts: true }).extend({
  quickFacts: QuickFactsDraft.optional(),  // proposed by the synth LLM only; confidence is added in code
  verdict: Guide.shape.verdict.omit({ confidence: true, confidenceBreakdown: true }),
  alternatives: z.array(AltDraft),
});
export type TGuideDraft = z.infer<typeof GuideDraft>;

/** All-unknown quick facts (used when the model omitted them). */
export function emptyQuickFacts(): NonNullable<TGuide["quickFacts"]> {
  return Object.fromEntries(QUICK_FACT_KEYS.map((k) => [k, { answer: "unknown", note: "Not verified", claimKeys: [], confidence: "unknown" }])) as unknown as NonNullable<TGuide["quickFacts"]>;
}

/** Attach code-owned fields. Confidences are placeholders until verify/tailor recomputes them. */
export function finalizeGuide(draft: TGuideDraft, appSlug: string, intake: TGuide["intake"]): TGuide {
  const g = {
    ...draft,
    quickFacts: draft.quickFacts ?? emptyQuickFacts(),
    appSlug,
    intake,
    artifacts: [] as TGuide["artifacts"],
    generatedAt: new Date().toISOString(),
    verdict: { ...draft.verdict, confidence: "unknown" as const },
    alternatives: draft.alternatives.map((a) => ({ ...a, confidence: "unknown" as const })),
  };
  return Guide.parse(g);
}

/** Make agentHelp.agentCanDo[].artifactId reference only valid (spec §14) artifact ids, else null. */
export function cleanArtifacts<G extends Pick<TGuideDraft, "agentHelp">>(g: G): G {
  const allowed = new Set<string>(ARTIFACT_IDS);
  g.agentHelp.agentCanDo = g.agentHelp.agentCanDo.map((t) => ({ ...t, artifactId: t.artifactId && allowed.has(t.artifactId) ? t.artifactId : null }));
  return g;
}

// ---------- On-demand drafted materials (spec §14) ----------
export class DraftError extends Error {
  constructor(message: string, public code: "not_found" | "not_ready" | "invalid_output" | "rate_limited") {
    super(message);
    this.name = "DraftError";
  }
}

export const isArtifactId = (id: string): id is ArtifactId => (ARTIFACT_IDS as readonly string[]).includes(id);
const DraftOut = z.object({ contentMd: z.string().min(1).max(6000) });
const DRAFT_TIMEOUT_MS = 50_000; // route maxDuration is 60 s

/** Drop [claim.key] citations that do not exist (the model may only cite existing claims). */
export function stripUnknownCitations(md: string, valid: Set<string>): string {
  return md.replace(/\[([a-z_]+\.[a-z0-9_.]+)\]/g, (m, k: string) => (valid.has(k) ? m : ""));
}

/**
 * Generate ONE drafted material with ONE Sonnet call, cache it in the guide (guideId) or in apps.default_guide.
 * `allow` is consulted only when an LLM call is actually needed (cache hits are free).
 */
export async function generateDraft(
  slug: string, artifactId: string, guideId?: string | null,
  opts: { deps?: Deps; allow?: () => Promise<boolean> } = {},
): Promise<{ artifact: TGuide["artifacts"][number]; cached: boolean; costUsd: number }> {
  if (!isArtifactId(artifactId)) throw new DraftError(`Unknown artifact "${artifactId}"`, "not_found");
  const d = opts.deps ?? (await defaultDeps());
  const app = await d.store.getAppBySlug(slug);
  if (!app) throw new DraftError(`Unknown app "${slug}"`, "not_found");
  if (!app.fact_base || !app.default_guide) throw new DraftError(`"${slug}" has no fact base yet`, "not_ready");

  let base: TGuide = app.default_guide;
  if (guideId) {
    const row = d.store.getGuide ? await d.store.getGuide(guideId) : null;
    if (!row || row.app_id !== app.id) throw new DraftError("Guide not found", "not_found");
    base = row.guide;
  }
  const hit = base.artifacts.find((a) => a.id === artifactId);
  if (hit) return { artifact: hit, cached: true, costUsd: 0 };
  if (opts.allow && !(await opts.allow())) throw new DraftError("Daily limit reached", "rate_limited");

  const claims = app.fact_base.claims;
  const valid = new Set(claims.map((c) => c.key));
  const cited = new Set(collectClaimKeys(base));
  const slim = claims.filter((c) => cited.has(c.key)).map((c) => ({ key: c.key, statement: c.statement.slice(0, 240) }));
  const ctx = new RunContext(`draft:${slug}:${artifactId}`, d, { maxMs: DRAFT_TIMEOUT_MS, hardMs: DRAFT_TIMEOUT_MS });
  let out;
  try {
    out = await ctx.llm({
      model: "synth", system: DRAFT_SYSTEM, schema: DraftOut, maxTokens: 1_500, timeoutMs: DRAFT_TIMEOUT_MS,
      user: draftUser({ name: app.name }, artifactId, slim.length ? slim : claims.slice(0, 40).map((c) => ({ key: c.key, statement: c.statement.slice(0, 240) })), base, base.intake),
    });
  } catch (e) {
    throw new DraftError(`Drafting failed: ${e instanceof Error ? e.message : "error"}`, "invalid_output");
  }
  const artifact = { id: artifactId, title: ARTIFACT_TITLES[artifactId], contentMd: stripUnknownCitations(out.contentMd, valid).trim() };
  const next: TGuide = { ...base, artifacts: [...base.artifacts.filter((a) => a.id !== artifactId), artifact] };
  try {
    if (guideId) await d.store.updateGuide?.(guideId, next);
    else await d.store.upsertApp({ slug, name: app.name, default_guide: next });
  } catch (e) {
    console.warn("draft cache write failed", e instanceof Error ? e.message : e); // still return the draft
  }
  return { artifact, cached: false, costUsd: ctx.budget.spent };
}
