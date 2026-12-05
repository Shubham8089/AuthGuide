import { NextResponse } from "next/server";
import { z } from "zod";
import { waitUntil } from "@vercel/functions";
import { assertSafeUrl } from "@/lib/fetcher";
import { normalizeWebsite } from "@/lib/pipeline/website";
import { startGenerate, checkRate } from "../../_server/backend";
import { clientIp, err, readJson } from "../../_server/http";

export const runtime = "nodejs";
export const maxDuration = 300;

const Body = z.object({
  query: z.string().trim().min(2).max(200),
  website: z.string().trim().max(300).optional().nullable(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return err(400, "bad_request", "query must be 2-200 characters");

  // Optional website (domain or URL): normalize to https://domain, then SSRF-check it.
  let website: string | null = null;
  if (parsed.data.website) {
    website = normalizeWebsite(parsed.data.website);
    if (!website) return err(400, "bad_website", "Enter a website like example.com");
    try { await assertSafeUrl(website); } catch { return err(400, "bad_website", "That website cannot be used"); }
  }

  // Cache hit -> { slug } (not counted). Otherwise create job, run pipeline via waitUntil.
  const result = await startGenerate(parsed.data.query, {
    allow: () => checkRate("generate", clientIp(req)),
    website,
  });
  if ("limited" in result) return err(429, "rate_limited", "Daily generation limit reached. Try again tomorrow.");
  if ("slug" in result) return NextResponse.json(result);
  waitUntil(result.run().catch((e) => console.error("pipeline failed", e instanceof Error ? e.message : e)));
  return NextResponse.json({ jobId: result.jobId });
}
