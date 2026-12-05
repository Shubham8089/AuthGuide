import { NextResponse } from "next/server";
import { getJobView } from "../../../_server/backend";
import { err } from "../../../_server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  const job = await getJobView(id, after);
  if (!job) return err(404, "not_found", "Job not found");
  return NextResponse.json(job);
}
