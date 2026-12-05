import { NextResponse } from "next/server";
import { getAppDetail } from "../../../_server/backend";
import { err } from "../../../_server/http";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const d = await getAppDetail(slug);
  if (!d) return err(404, "not_found", "App not found");
  return NextResponse.json(d);
}
