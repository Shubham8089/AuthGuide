import { NextResponse } from "next/server";
import { z } from "zod";
import { IntakeAnswers } from "@/components/intake-schema";
import { tailor, checkRate } from "../../_server/backend";
import { clientIp, err, readJson } from "../../_server/http";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({ slug: z.string().min(1).max(100), intake: IntakeAnswers });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return err(400, "bad_request", "Expected { slug, intake }");
  if (!(await checkRate("tailor", clientIp(req)))) return err(429, "rate_limited", "Daily tailoring limit reached.");
  try {
    const r = await tailor(parsed.data.slug, parsed.data.intake);
    if (!r) return err(404, "not_found", "App not found");
    return NextResponse.json(r);
  } catch (e) {
    return err(500, "tailor_failed", e instanceof Error ? e.message : "Tailoring failed");
  }
}
