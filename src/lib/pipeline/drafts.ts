// LLM-facing guide shape: same as Guide but WITHOUT fields that code owns (confidence, appSlug, intake, generatedAt).
import { z } from "zod";
import { Alternative, Guide } from "../schema";
import type { TGuide } from "../schema";
import { ARTIFACT_IDS } from "./prompts";

const AltDraft = Alternative.omit({ confidence: true });

export const GuideDraft = Guide.omit({ appSlug: true, intake: true, generatedAt: true, verdict: true, alternatives: true }).extend({
  verdict: Guide.shape.verdict.omit({ confidence: true }),
  alternatives: z.array(AltDraft),
});
export type TGuideDraft = z.infer<typeof GuideDraft>;

/** Attach code-owned fields. Confidences are placeholders until verify/tailor recomputes them. */
export function finalizeGuide(draft: TGuideDraft, appSlug: string, intake: TGuide["intake"]): TGuide {
  const g = {
    ...draft,
    appSlug,
    intake,
    generatedAt: new Date().toISOString(),
    verdict: { ...draft.verdict, confidence: "unknown" as const },
    alternatives: draft.alternatives.map((a) => ({ ...a, confidence: "unknown" as const })),
  };
  return Guide.parse(g);
}

/** Keep only known artifact ids and make agentCanDo point only to artifacts that exist. */
export function cleanArtifacts<G extends Pick<TGuideDraft, "artifacts" | "agentHelp">>(g: G): G {
  const allowed = new Set<string>(ARTIFACT_IDS);
  const seen = new Set<string>();
  g.artifacts = g.artifacts.filter((a) => allowed.has(a.id) && !seen.has(a.id) && !!seen.add(a.id));
  const ids = new Set(g.artifacts.map((a) => a.id));
  g.agentHelp.agentCanDo = g.agentHelp.agentCanDo.map((t) => ({ ...t, artifactId: t.artifactId && ids.has(t.artifactId) ? t.artifactId : null }));
  return g;
}
