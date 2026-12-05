import { NextResponse } from "next/server";

export function err(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

export async function readJson(req: Request): Promise<unknown> {
  try { return await req.json(); } catch { return undefined; }
}
