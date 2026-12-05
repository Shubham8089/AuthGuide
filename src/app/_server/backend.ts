// Adapter between routes/pages and the shared libs (db, ratelimit, pipeline).
// Until Agent A (src/lib/db.ts, ratelimit.ts) and Agent B (src/lib/pipeline/**) land, this file
// runs a STUB backed by tests/fixtures. To wire for real, replace the bodies marked STUB with
// calls to the specs §23 signatures (listApps, getAppBySlug, createJob, getJob, saveGuide,
// getGuide, bumpUsage, runPipeline, tailorGuide). Nothing else in src/app needs to change.
import { Guide, FactBase, type TGuide, type TFactBase } from "@/lib/schema";
import { IntakeQuestion, type TIntakeAnswers, type TIntakeQuestion } from "@/components/intake-schema";
import { z } from "zod";
import attioGuide from "../../../tests/fixtures/attio-guide.json";
import attioFacts from "../../../tests/fixtures/attio-factbase.json";
import followups from "../../../tests/fixtures/followups.json";

export type AppSummary = {
  slug: string; name: string; category: string | null; summary: string | null;
  overall_confidence: string | null; difficulty: string | null; is_seeded: boolean;
  approval_wait?: string | null;
};
export type AppDetail = {
  app: AppSummary & { website: string | null; docs_root: string | null; last_researched_at: string | null; status: string };
  factBase: TFactBase | null; defaultGuide: TGuide | null; followupQuestions: TIntakeQuestion[];
};
export type JobEvent = { id: number; step: string; message: string; created_at: string };
export type JobView = { status: "queued" | "running" | "done" | "failed"; appSlug: string | null; error?: string | null; events: JobEvent[] };

const fb = FactBase.parse(attioFacts);
const dg = Guide.parse(attioGuide);
const fq = z.array(IntakeQuestion).parse(followups);

// ---------- STUB state ----------
type G = typeof globalThis & { __ag?: { guides: Map<string, { guide: TGuide }>; jobs: Map<string, { query: string; t0: number }>; usage: Map<string, number> } };
const g = globalThis as G;
const store = (g.__ag ??= { guides: new Map(), jobs: new Map(), usage: new Map() });

const STUB_APPS: AppDetail["app"][] = [{
  slug: "attio", name: "Attio", category: "CRM", summary: fb.app.summary, overall_confidence: "high",
  difficulty: dg.verdict.difficulty, is_seeded: true, approval_wait: dg.verdict.approvalWait,
  website: fb.app.website, docs_root: fb.app.docsRoot, last_researched_at: fb.researchedAt, status: "ready",
}];

export async function listApps(q?: string): Promise<AppSummary[]> {
  const n = (q ?? "").trim().toLowerCase();
  return STUB_APPS.filter((a) => !n || a.name.toLowerCase().includes(n) || a.slug.includes(n) || (a.category ?? "").toLowerCase().includes(n));
}

export async function getAppDetail(slug: string): Promise<AppDetail | null> {
  const app = STUB_APPS.find((a) => a.slug === slug);
  return app ? { app, factBase: fb, defaultGuide: dg, followupQuestions: fq } : null;
}

export async function getGuideById(id: string): Promise<{ guide: TGuide; app: AppDetail["app"]; factBase: TFactBase | null } | null> {
  const row = store.guides.get(id);
  if (!row) return null;
  const app = STUB_APPS.find((a) => a.slug === row.guide.appSlug);
  return app ? { guide: row.guide, app, factBase: fb } : null;
}

export async function startGenerate(
  query: string,
  opts: { allow: () => Promise<boolean> },
): Promise<{ jobId: string; run: () => Promise<void> } | { slug: string } | { limited: true }> {
  const hit = STUB_APPS.find((a) => a.name.toLowerCase() === query.trim().toLowerCase() || a.slug === query.trim().toLowerCase());
  if (hit) return { slug: hit.slug };
  if (!(await opts.allow())) return { limited: true };
  // REAL: const jobId = await createJob(query); return { jobId, run: () => runPipeline(jobId, query) };
  const id = crypto.randomUUID();
  store.jobs.set(id, { query, t0: Date.now() });
  return { jobId: id, run: async () => {} };
}

const STUB_STEPS: [string, string][] = [
  ["resolve", "Identified the app and its docs site"], ["discover", "Found candidate pages, fetching the most relevant"],
  ["fetch", "Read documentation pages"], ["extract", "Extracted facts from pages"], ["community", "Checked community threads"],
  ["synthesize", "Writing the guide"], ["verify", "Verified quotes against sources"],
];
export async function getJobView(id: string, after = 0): Promise<JobView | null> {
  const j = store.jobs.get(id);
  if (!j) return null;
  const k = Math.min(STUB_STEPS.length, Math.floor((Date.now() - j.t0) / 1500));
  const events = STUB_STEPS.slice(0, k).map(([step, message], i) => ({ id: i + 1, step, message, created_at: new Date(j.t0 + i * 1500).toISOString() }));
  const done = k >= STUB_STEPS.length;
  if (done) events.push({ id: 99, step: "done", message: "Guide ready.", created_at: new Date().toISOString() });
  return { status: done ? "done" : "running", appSlug: done ? "attio" : null, events: events.filter((e) => e.id > after) };
}

export async function tailor(slug: string, intake: TIntakeAnswers): Promise<{ guideId: string; url: string } | null> {
  if (!STUB_APPS.some((a) => a.slug === slug)) return null;
  const id = crypto.randomUUID();
  store.guides.set(id, { guide: { ...dg, intake, generatedAt: new Date().toISOString() } });
  return { guideId: id, url: `/g/${id}` };
}

export async function checkRate(kind: "generate" | "tailor", ip: string): Promise<boolean> {
  const limit = kind === "generate" ? 5 : 30;
  const key = `${kind}:${new Date().toISOString().slice(0, 10)}:${ip}`;
  const n = (store.usage.get(key) ?? 0) + 1;
  store.usage.set(key, n);
  return n <= limit;
}
