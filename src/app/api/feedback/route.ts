import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, getAppBySlug } from "@/lib/db";
import { consumeRateLimit, hashIp } from "@/lib/ratelimit";
import { aggregate, NOTE_MAX, type DbFeedbackRow } from "@/lib/feedback";
import { clientIp, err, readJson } from "../../_server/http";

export const runtime = "nodejs";
export const maxDuration = 10;

const Body = z.object({
  slug: z.string().min(1).max(100),
  guideId: z.string().uuid().optional(),
  stepOrder: z.number().int().min(0).max(1000).optional(),
  claimKey: z.string().min(1).max(200).optional(),
  answer: z.enum(["yes", "somewhat", "no"]),
  note: z.string().trim().max(NOTE_MAX).optional(),
  sessionId: z.string().min(8).max(64),
});

const unavailable = () => err(503, "feedback_unavailable", "Feedback is unavailable.");

/** Table missing / not exposed yet (Postgres 42P01, PostgREST PGRST205). */
function isMissingTable(e: { code?: string; message?: string } | null): boolean {
  if (!e) return false;
  return e.code === "42P01" || e.code === "PGRST205" || /relation .*feedback.* does not exist|schema cache/i.test(e.message ?? "");
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return err(400, "bad_request", "Invalid feedback.");
  const b = parsed.data;
  try {
    const app = await getAppBySlug(b.slug);
    if (!app) return err(404, "not_found", "App not found");
    const ip = clientIp(req);
    const decision = await consumeRateLimit(ip, "feedback");
    if (!decision.ok) return err(429, "rate_limited", "Too many feedback submissions today.");

    const db = getDb();
    const note = b.answer === "yes" ? null : b.note || null;
    const claimKey = b.claimKey ?? null;
    const stepOrder = b.stepOrder ?? null;
    let q = db.from("feedback").select("id").eq("app_id", app.id).eq("session_id", b.sessionId);
    q = claimKey === null ? q.is("claim_key", null) : q.eq("claim_key", claimKey);
    q = stepOrder === null ? q.is("step_order", null) : q.eq("step_order", stepOrder);
    const found = await q.limit(1);
    if (found.error) return isMissingTable(found.error) ? unavailable() : err(500, "feedback_failed", "Could not save feedback.");
    const existing = (found.data as { id: string }[] | null)?.[0];
    const res = existing
      ? await db.from("feedback").update({ answer: b.answer, note, guide_id: b.guideId ?? null }).eq("id", existing.id)
      : await db.from("feedback").insert({
          app_id: app.id, guide_id: b.guideId ?? null, step_order: stepOrder, claim_key: claimKey,
          answer: b.answer, note, session_id: b.sessionId, ip_hash: hashIp(ip),
        });
    if (res.error) {
      if (isMissingTable(res.error)) return unavailable();
      if (res.error.code === "23505") return NextResponse.json({ ok: true });
      return err(500, "feedback_failed", "Could not save feedback.");
    }
    return NextResponse.json({ ok: true });
  } catch {
    return unavailable();
  }
}

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug");
  if (!slug || slug.length > 100) return err(400, "bad_request", "slug required");
  try {
    const app = await getAppBySlug(slug);
    if (!app) return err(404, "not_found", "App not found");
    const res = await getDb().from("feedback").select("answer,session_id,step_order,claim_key").eq("app_id", app.id).limit(5000);
    if (res.error) return isMissingTable(res.error) ? unavailable() : err(500, "feedback_failed", "Could not load feedback.");
    return NextResponse.json(aggregate((res.data ?? []) as DbFeedbackRow[]), { headers: { "Cache-Control": "public, max-age=60" } });
  } catch {
    return unavailable();
  }
}
