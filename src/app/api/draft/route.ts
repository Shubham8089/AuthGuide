import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/ratelimit";
import { DraftError, generateDraft } from "@/lib/pipeline";
import { ARTIFACT_IDS } from "@/lib/pipeline/prompts";
import { clientIp, err, readJson } from "../../_server/http";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  slug: z.string().min(1).max(100),
  guideId: z.string().min(1).max(100).optional(),
  artifactId: z.enum(ARTIFACT_IDS),
});

/** On-demand drafted material (specs §14). Cached in the guide (guideId) or in the app's default guide. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return err(400, "bad_request", "Expected { slug, guideId?, artifactId }");
  const { slug, guideId, artifactId } = parsed.data;
  const ip = clientIp(req);
  try {
    // Cache hits are free; the daily "tailor" limit is consumed only when the model is called.
    const r = await generateDraft(slug, artifactId, guideId, { allow: async () => (await consumeRateLimit(ip, "tailor")).ok });
    return NextResponse.json({ artifact: r.artifact, cached: r.cached });
  } catch (e) {
    if (e instanceof DraftError) {
      if (e.code === "not_found" || e.code === "not_ready") return err(404, "not_found", e.message);
      if (e.code === "rate_limited") return err(429, "rate_limited", "Daily drafting limit reached.");
      return err(500, "draft_failed", e.message);
    }
    return err(500, "draft_failed", e instanceof Error ? e.message : "Drafting failed");
  }
}
