import { NextResponse } from "next/server";
import { listApps } from "../../_server/backend";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? undefined;
  return NextResponse.json({ apps: await listApps(q) });
}
