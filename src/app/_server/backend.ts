// Adapter between routes/pages and the shared libs (db, ratelimit, pipeline).
import { cache } from "react";
import { revalidatePath } from "next/cache";
import type { TGuide, TFactBase } from "@/lib/schema";
import type { TIntakeAnswers, TIntakeQuestion } from "@/components/intake-schema";
import * as db from "@/lib/db";
import { consumeRateLimit } from "@/lib/ratelimit";
import { runPipeline, tailorGuide } from "@/lib/pipeline";
import { type SiteCandidate } from "@/lib/pipeline/website";
import { findCandidates } from "@/lib/pipeline/guess";
import { braveSearch } from "@/lib/search";

export type AppSummary = {
  slug: string; name: string; category: string | null; summary: string | null;
  overall_confidence: string | null; difficulty: string | null; is_seeded: boolean;
  approval_wait?: string | null; website?: string | null;
};
export type AppDetail = {
  app: AppSummary & { website: string | null; docs_root: string | null; last_researched_at: string | null; status: string };
  factBase: TFactBase | null; defaultGuide: TGuide | null; followupQuestions: TIntakeQuestion[];
};
export type JobEvent = { id: number; step: string; message: string; created_at: string };
export type JobView = { status: "queued" | "running" | "done" | "failed"; appSlug: string | null; error?: string | null; events: JobEvent[] };


function summary(a: db.AppRow): AppSummary {
  return {
    slug: a.slug, name: a.name, category: a.category, summary: a.summary,
    overall_confidence: a.overall_confidence, difficulty: a.default_guide?.verdict.difficulty ?? null,
    is_seeded: a.is_seeded, approval_wait: a.default_guide?.verdict.approvalWait ?? null, website: a.website,
  };
}
function detail(a: db.AppRow): AppDetail["app"] {
  return { ...summary(a), website: a.website, docs_root: a.docs_root, last_researched_at: a.last_researched_at, status: a.status };
}

// React cache(): generateMetadata + page (and layout siblings) share one read per request.
export const listApps = cache(async (q?: string): Promise<AppSummary[]> => {
  return (await db.listApps(q)).map(summary);
});

export const getAppDetail = cache(async (slug: string): Promise<AppDetail | null> => {
  const a = await db.getAppBySlug(slug);
  if (!a || a.status !== "ready") return null;
  return { app: detail(a), factBase: a.fact_base, defaultGuide: a.default_guide, followupQuestions: (a.followup_questions ?? []) as TIntakeQuestion[] };
});

export const getGuideById = cache(async (id: string): Promise<{ guide: TGuide; app: AppDetail["app"]; factBase: TFactBase | null } | null> => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null; // not a uuid: avoid a DB error, answer 404
  const r = await db.getGuide(id);
  return r ? { guide: r.guide.guide, app: detail(r.app), factBase: r.app.fact_base } : null;
});

/** Pages are ISR (60s). When a job finishes, refresh the pages that show the new app right away. Never throws. */
async function refreshAfterJob(jobId: string): Promise<void> {
  try {
    const v = await getJobView(jobId);
    if (v?.status !== "done") return;
    revalidatePath("/");
    revalidatePath("/sitemap.xml");
    if (v.appSlug) { revalidatePath(`/apps/${v.appSlug}`); revalidatePath(`/apps/${v.appSlug}/intake`); }
  } catch (e) {
    console.warn("revalidate after job failed", e instanceof Error ? e.message : e);
  }
}

export async function startGenerate(
  query: string,
  opts: { allow: () => Promise<boolean>; /** normalized https://domain, already validated */ website?: string | null },
): Promise<{ jobId: string; run: () => Promise<void> } | { slug: string } | { limited: true }> {
  const q = query.trim();
  const slugGuess = q.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const hit = await db.findApp({ slug: slugGuess, name: q });
  if (hit && hit.status === "ready") return { slug: hit.slug };
  if (!(await opts.allow())) return { limited: true };
  const website = opts.website ?? null;
  // No schema change: the website rides along in jobs.query as "name | website".
  const job = await db.createJob(website ? `${q} | ${website.replace(/^https:\/\//, "")}` : q);
  return { jobId: job.id, run: async () => { await runPipeline(job.id, q, { website }); await refreshAfterJob(job.id); } };
}

export async function getJobView(id: string, after = 0): Promise<JobView | null> {
  const r = await db.getJob(id, after);
  if (!r) return null;
  return {
    status: r.job.status, appSlug: r.appSlug, error: r.job.error,
    events: r.events.map((e) => ({ id: e.id, step: e.step, message: e.message, created_at: e.created_at })),
  };
}

export async function tailor(slug: string, intake: TIntakeAnswers): Promise<{ guideId: string; url: string } | null> {
  const app = await db.getAppBySlug(slug);
  if (!app || app.status !== "ready") return null;
  const cached = await db.getGuideByIntake(app.id, intake);
  if (cached) return { guideId: cached.id, url: `/g/${cached.id}` };
  const { guide } = await tailorGuide(slug, intake);
  const row = await db.saveGuide({ appId: app.id, intake, guide, model: process.env.MODEL_SYNTH ?? null });
  return { guideId: row.id, url: `/g/${row.id}` };
}

export async function checkRate(kind: "generate" | "tailor" | "feedback", ip: string): Promise<boolean> {
  return (await consumeRateLimit(ip, kind)).ok;
}

/** Up to 4 scored candidate sites for a product name ("Is it one of these?" chips). Empty when nothing matches. */
export async function findCandidateSites(q: string): Promise<SiteCandidate[]> {
  return findCandidates(q, braveSearch);
}
