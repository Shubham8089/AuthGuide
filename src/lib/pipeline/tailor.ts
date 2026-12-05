// Tailoring (specs §13): fact base + intake -> tailored guide. One Sonnet call; may only cite existing claim keys.
import { Guide } from "../schema";
import type { TGuide } from "../schema";
import { RunContext } from "./context";
import { cleanArtifacts, finalizeGuide, GuideDraft } from "./drafts";
import { defaultDeps } from "./deps";
import { TAILOR_SYSTEM, tailorUser } from "./prompts";
import type { Deps, TIntakeAnswers } from "./types";
import { applyGuideConfidences, invalidClaimKeys, normalizeIntake } from "./util";

export class TailorError extends Error {
  constructor(message: string, public code: "not_found" | "not_ready" | "invalid_output") {
    super(message);
    this.name = "TailorError";
  }
}

/**
 * Returns the tailored guide (NOT persisted: the API route normalizes/hashes the intake, caches and calls saveGuide;
 * see normalizeIntake / intakeHash exports). Throws TailorError.
 */
export async function tailorGuide(
  appSlug: string, intake: TIntakeAnswers, deps?: Deps,
): Promise<{ guide: TGuide; costUsd: number }> {
  const d = deps ?? (await defaultDeps());
  const app = await d.store.getAppBySlug(appSlug);
  if (!app) throw new TailorError(`Unknown app "${appSlug}"`, "not_found");
  if (!app.fact_base || !app.default_guide) throw new TailorError(`"${appSlug}" has no fact base yet`, "not_ready");

  const clean = normalizeIntake(intake);
  const claims = app.fact_base.claims;
  const valid = new Set(claims.map((c) => c.key));
  const ctx = new RunContext(`tailor:${appSlug}`, d);
  const slim = claims.map(({ key, section, statement, claimType, confidence, conflict }) => ({ key, section, statement, claimType, confidence, conflict }));

  let note: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    let draft;
    try {
      draft = await ctx.llm({
        model: "synth", system: TAILOR_SYSTEM, schema: GuideDraft, maxTokens: 12_000,
        user: tailorUser({ name: app.name }, slim, app.default_guide, clean, note),
      });
    } catch (e) {
      if (attempt === 1) throw new TailorError(`Tailoring failed: ${e instanceof Error ? e.message : "error"}`, "invalid_output");
      note = e instanceof Error ? e.message.slice(0, 300) : "invalid output";
      continue;
    }
    const bad = invalidClaimKeys(draft, valid);
    if (bad.length) {
      if (attempt === 1) throw new TailorError(`Tailored guide cites unknown claim keys: ${bad.slice(0, 10).join(", ")}`, "invalid_output");
      note = `these claimKeys do not exist: ${bad.slice(0, 15).join(", ")}. Cite only keys from fact-base.json.`;
      continue;
    }
    const guide = finalizeGuide(cleanArtifacts(draft), appSlug, clean);
    applyGuideConfidences(guide, claims); // verdict.confidence = lowest cited claim
    return { guide: Guide.parse(guide), costUsd: ctx.budget.spent };
  }
  throw new TailorError("Tailoring failed", "invalid_output");
}
