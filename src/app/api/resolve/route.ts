import { NextResponse } from "next/server";
import { checkRate, findCandidateSites } from "../../_server/backend";
import { clientIp, err } from "../../_server/http";

export const runtime = "nodejs";
export const maxDuration = 30;

/** GET /api/resolve?q=name -> up to 4 candidate official sites for the "Is it one of these?" chips. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 200) return err(400, "bad_request", "q must be 2-200 characters");
  if (!(await checkRate("tailor", clientIp(req)))) return err(429, "rate_limited", "Too many lookups. Enter the website instead.");
  try {
    return NextResponse.json({ candidates: await findCandidateSites(q) });
  } catch (e) {
    console.warn("resolve failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ candidates: [] });
  }
}
