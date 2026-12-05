import { NextResponse } from "next/server";
import { getDb, type AppRow } from "@/lib/db";
import { isPaidRequirementClaim } from "@/lib/paid";
import type { TClaim } from "@/lib/schema";
import type { ManualCheck, VerificationApp, VerificationData } from "../../../../scripts/verify-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CACHE = { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" };

function summarize(a: AppRow): VerificationApp {
  const claims: TClaim[] = a.fact_base?.claims ?? [];
  const count = (l: string) => claims.filter((c) => c.confidence === l).length;
  const evidence = claims.flatMap((c) => c.evidence ?? []);
  const qf: Record<string, { answer?: string } | undefined> = a.default_guide?.quickFacts ?? {};
  const quickFacts: VerificationApp["quickFacts"] = {};
  for (const [k, v] of Object.entries(qf)) if (v?.answer === "yes" || v?.answer === "no" || v?.answer === "unknown") quickFacts[k] = v.answer;
  const date = (a.last_researched_at ?? a.fact_base?.researchedAt ?? null)?.slice(0, 10) ?? null;
  return {
    slug: a.slug,
    name: a.name,
    researchedAt: a.last_researched_at,
    overallConfidence: a.overall_confidence,
    claims: { total: claims.length, high: count("high"), medium: count("medium"), low: count("low"), unknown: count("unknown") },
    evidence: { verified: evidence.filter((e) => e.quoteVerified).length, total: evidence.length },
    tested: claims.filter((c) => c.tested).map((c) => ({ key: c.key, statement: c.statement, date })),
    quickFacts,
    paidRequirementClaims: claims.filter((c) => isPaidRequirementClaim(c)).length,
    unknowns: a.default_guide?.unknowns ?? [],
  };
}

type CheckRow = {
  method: string; result: ManualCheck["result"]; note: string | null; checked_at: string;
  claims: { key: string; app_id: string } | { key: string; app_id: string }[] | null;
};

/** Fails soft: any DB problem yields empty lists, never a 500. */
export async function GET() {
  const empty: VerificationData = { generatedAt: new Date().toISOString(), apps: [], manualChecks: [] };
  try {
    const db = getDb();
    const appsRes = await db
      .from("apps")
      .select("id,slug,name,overall_confidence,last_researched_at,fact_base,default_guide")
      .eq("status", "ready")
      .order("slug");
    if (appsRes.error) return NextResponse.json(empty, { headers: CACHE });
    const rows = (appsRes.data ?? []) as unknown as AppRow[];
    const slugById = new Map(rows.map((a) => [a.id, a.slug]));

    let manualChecks: ManualCheck[] = [];
    const vRes = await db
      .from("verifications")
      .select("method,result,note,checked_at,claims(key,app_id)")
      .order("checked_at", { ascending: true });
    if (!vRes.error) {
      manualChecks = ((vRes.data ?? []) as unknown as CheckRow[]).flatMap((v) => {
        const c = Array.isArray(v.claims) ? v.claims[0] : v.claims;
        const slug = c ? slugById.get(c.app_id) : undefined;
        return c && slug
          ? [{ appSlug: slug, claimKey: c.key, method: v.method, result: v.result, note: v.note, checkedAt: v.checked_at }]
          : [];
      });
    }
    return NextResponse.json({ ...empty, apps: rows.map(summarize), manualChecks }, { headers: CACHE });
  } catch {
    return NextResponse.json(empty, { headers: CACHE });
  }
}
