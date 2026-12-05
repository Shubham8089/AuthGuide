import { NextResponse } from "next/server";
import { getGuideById } from "../../../_server/backend";
import { err } from "../../../_server/http";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const r = await getGuideById(id);
  if (!r) return err(404, "not_found", "Guide not found");
  return NextResponse.json({ guide: r.guide, app: r.app });
}
