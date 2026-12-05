// Supabase server client (service role) and typed queries. Tables per supabase/migrations/0001_init.sql.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import type { TClaim, TFactBase, TGuide } from "./schema";

let client: SupabaseClient | null = null;
export function getDb(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`db ${what}: ${res.error.message}`);
  return res.data as T;
}

export type ConfidenceLevel = "high" | "medium" | "low" | "unknown";
export type AppStatus = "pending" | "researching" | "ready" | "failed";
export type JobStatus = "queued" | "running" | "done" | "failed";
export type SourceTierT = "official" | "provider_community" | "dev_community" | "other";

export interface AppRow {
  id: string;
  slug: string;
  name: string;
  website: string | null;
  docs_root: string | null;
  category: string | null;
  summary: string | null;
  is_seeded: boolean;
  status: AppStatus;
  fact_base: TFactBase | null;
  followup_questions: unknown[] | null;
  default_guide: TGuide | null;
  overall_confidence: ConfidenceLevel | null;
  last_researched_at: string | null;
  created_at: string;
  updated_at: string;
}
export type AppUpsert = Partial<Omit<AppRow, "id" | "created_at" | "updated_at">> & { slug: string; name: string };

export interface SourceRow {
  id: string;
  app_id: string;
  url: string;
  title: string | null;
  tier: SourceTierT;
  site: string | null;
  published_at: string | null;
  fetched_at: string;
  content_md: string | null;
  content_hash: string | null;
  http_status: number | null;
}
export interface SourceInput {
  url: string;
  title?: string | null;
  tier: SourceTierT;
  site?: string | null;
  publishedAt?: string | null;
  contentMd?: string | null;
  httpStatus?: number | null;
}

export interface JobRow {
  id: string;
  query: string;
  app_id: string | null;
  status: JobStatus;
  error: string | null;
  cost_usd: number | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}
export interface JobEventRow {
  id: number;
  job_id: string;
  step: string;
  message: string;
  data: unknown;
  created_at: string;
}
export interface GuideRow {
  id: string;
  app_id: string;
  intake: unknown;
  intake_hash: string | null;
  guide: TGuide;
  model: string | null;
  created_at: string;
}

const MAX_CONTENT = 200 * 1024;

/** sha256 of intake with sorted keys/arrays (specs §13). */
export function hashIntake(intake: Record<string, string | string[]>): string {
  const norm: Record<string, string | string[]> = {};
  for (const k of Object.keys(intake).sort()) {
    const v = intake[k];
    norm[k] = Array.isArray(v) ? [...v].sort() : v;
  }
  return createHash("sha256").update(JSON.stringify(norm)).digest("hex");
}

// ---- apps ----

export async function getAppBySlug(slug: string): Promise<AppRow | null> {
  const res = await getDb().from("apps").select("*").eq("slug", slug).maybeSingle();
  return must(res, "getAppBySlug") as AppRow | null;
}

export async function getAppById(id: string): Promise<AppRow | null> {
  const res = await getDb().from("apps").select("*").eq("id", id).maybeSingle();
  return must(res, "getAppById") as AppRow | null;
}

/** Match by slug, exact name (case-insensitive) or website domain. Used by pipeline resolve. */
export async function findApp(opts: { slug?: string; name?: string; domain?: string }): Promise<AppRow | null> {
  const db = getDb();
  if (opts.slug) {
    const a = await getAppBySlug(opts.slug);
    if (a) return a;
  }
  if (opts.name) {
    const res = await db.from("apps").select("*").ilike("name", opts.name.replace(/[%_]/g, "\\$&")).limit(1);
    const rows = must(res, "findApp(name)") as AppRow[];
    if (rows[0]) return rows[0];
  }
  if (opts.domain) {
    const d = opts.domain.replace(/[%_]/g, "\\$&");
    const res = await db.from("apps").select("*").or(`website.ilike.%${d}%,docs_root.ilike.%${d}%`).limit(1);
    const rows = must(res, "findApp(domain)") as AppRow[];
    if (rows[0]) return rows[0];
  }
  return null;
}

export async function upsertApp(app: AppUpsert): Promise<AppRow> {
  const res = await getDb()
    .from("apps")
    .upsert({ ...app, updated_at: new Date().toISOString() }, { onConflict: "slug" })
    .select("*")
    .single();
  return must(res, "upsertApp") as AppRow;
}

export async function listApps(q?: string): Promise<AppRow[]> {
  let query = getDb()
    .from("apps")
    .select(
      "id,slug,name,website,docs_root,category,summary,is_seeded,status,overall_confidence,last_researched_at,created_at,updated_at,default_guide",
    )
    .eq("status", "ready")
    .order("is_seeded", { ascending: false })
    .order("name", { ascending: true });
  if (q && q.trim()) {
    const t = q.trim().replace(/[%_,()]/g, " ");
    query = query.or(`name.ilike.%${t}%,slug.ilike.%${t}%,website.ilike.%${t}%`);
  }
  return must(await query, "listApps") as unknown as AppRow[];
}

// ---- sources / claims ----

export async function insertSources(appId: string, sources: SourceInput[]): Promise<SourceRow[]> {
  if (sources.length === 0) return [];
  const rows = sources.map((s) => {
    const content = s.contentMd ? s.contentMd.slice(0, MAX_CONTENT) : null;
    let site = s.site ?? null;
    if (!site) {
      try {
        site = new URL(s.url).hostname;
      } catch {
        /* leave null */
      }
    }
    return {
      app_id: appId,
      url: s.url,
      title: s.title ?? null,
      tier: s.tier,
      site,
      published_at: s.publishedAt ?? null,
      fetched_at: new Date().toISOString(),
      content_md: content,
      content_hash: content ? createHash("sha256").update(content).digest("hex") : null,
      http_status: s.httpStatus ?? null,
    };
  });
  const res = await getDb().from("sources").upsert(rows, { onConflict: "app_id,url" }).select("*");
  return must(res, "insertSources") as SourceRow[];
}

export async function getSources(appId: string, withContent = true): Promise<SourceRow[]> {
  const cols = withContent
    ? "*"
    : "id,app_id,url,title,tier,site,published_at,fetched_at,content_hash,http_status";
  const res = await getDb().from("sources").select(cols).eq("app_id", appId);
  return must(res, "getSources") as unknown as SourceRow[];
}

/** Delete all claims for the app, then insert the new set. */
export async function replaceClaims(appId: string, claims: TClaim[]): Promise<void> {
  const db = getDb();
  must(await db.from("claims").delete().eq("app_id", appId).select("id"), "replaceClaims(delete)");
  if (claims.length === 0) return;
  const rows = claims.map((c) => ({
    app_id: appId,
    key: c.key,
    section: c.section,
    statement: c.statement,
    claim_type: c.claimType,
    confidence: c.confidence,
    confidence_reasons: c.confidenceReasons,
    evidence: c.evidence,
    conflict: c.conflict,
    tested: c.tested ?? false,
  }));
  must(await db.from("claims").insert(rows).select("id"), "replaceClaims(insert)");
}

// ---- jobs ----

export async function createJob(query: string, appId?: string | null): Promise<JobRow> {
  const res = await getDb()
    .from("jobs")
    .insert({ query, app_id: appId ?? null, status: "queued" })
    .select("*")
    .single();
  return must(res, "createJob") as JobRow;
}

export async function updateJob(
  id: string,
  patch: Partial<Pick<JobRow, "status" | "error" | "cost_usd" | "app_id" | "started_at" | "finished_at">>,
): Promise<void> {
  must(await getDb().from("jobs").update(patch).eq("id", id).select("id"), "updateJob");
}

export async function addJobEvent(
  jobId: string,
  step: string,
  message: string,
  data?: unknown,
): Promise<JobEventRow> {
  const res = await getDb()
    .from("job_events")
    .insert({ job_id: jobId, step, message, data: data ?? null })
    .select("*")
    .single();
  return must(res, "addJobEvent") as JobEventRow;
}

export async function getJob(
  id: string,
  afterEventId = 0,
): Promise<{ job: JobRow; events: JobEventRow[]; appSlug: string | null } | null> {
  const db = getDb();
  const jobRes = await db.from("jobs").select("*").eq("id", id).maybeSingle();
  const job = must(jobRes, "getJob") as JobRow | null;
  if (!job) return null;
  const ev = await db.from("job_events").select("*").eq("job_id", id).gt("id", afterEventId).order("id", { ascending: true });
  const events = must(ev, "getJob(events)") as JobEventRow[];
  let appSlug: string | null = null;
  if (job.app_id) appSlug = (await getAppById(job.app_id))?.slug ?? null;
  return { job, events, appSlug };
}

/** A queued/running job for the same app, to avoid duplicate pipelines (specs §17). */
export async function findRunningJobForApp(appId: string): Promise<JobRow | null> {
  const res = await getDb()
    .from("jobs")
    .select("*")
    .eq("app_id", appId)
    .in("status", ["queued", "running"])
    .order("created_at", { ascending: false })
    .limit(1);
  return (must(res, "findRunningJobForApp") as JobRow[])[0] ?? null;
}

// ---- guides ----

export async function saveGuide(args: {
  appId: string;
  intake: Record<string, string | string[]> | null;
  guide: TGuide;
  model?: string | null;
}): Promise<GuideRow> {
  const intakeHash = args.intake ? hashIntake(args.intake) : null;
  const row = {
    app_id: args.appId,
    intake: args.intake,
    intake_hash: intakeHash,
    guide: args.guide,
    model: args.model ?? null,
  };
  const q = intakeHash
    ? getDb().from("guides").upsert(row, { onConflict: "app_id,intake_hash" }).select("*").single()
    : getDb().from("guides").insert(row).select("*").single();
  return must(await q, "saveGuide") as GuideRow;
}

export async function getGuideByIntake(
  appId: string,
  intake: Record<string, string | string[]>,
): Promise<GuideRow | null> {
  const res = await getDb()
    .from("guides")
    .select("*")
    .eq("app_id", appId)
    .eq("intake_hash", hashIntake(intake))
    .maybeSingle();
  return must(res, "getGuideByIntake") as GuideRow | null;
}

/** Replace the stored guide JSON of an existing guides row (used to cache on-demand drafts). */
export async function updateGuide(id: string, guide: TGuide): Promise<void> {
  must(await getDb().from("guides").update({ guide }).eq("id", id).select("id").single(), "updateGuide");
}

export async function getGuide(id: string): Promise<{ guide: GuideRow; app: AppRow } | null> {
  const res = await getDb().from("guides").select("*").eq("id", id).maybeSingle();
  const guide = must(res, "getGuide") as GuideRow | null;
  if (!guide) return null;
  const app = await getAppById(guide.app_id);
  if (!app) return null;
  return { guide, app };
}

// ---- usage (rate limiting) ----

export async function getUsage(day: string, ipHash: string): Promise<number> {
  const res = await getDb().from("usage").select("generations").eq("day", day).eq("ip_hash", ipHash).maybeSingle();
  return (must(res, "getUsage") as { generations: number } | null)?.generations ?? 0;
}

/** Total generations today across all (non-tailor) ip hashes. */
export async function getGlobalGenerations(day: string): Promise<number> {
  const res = await getDb().from("usage").select("generations, ip_hash").eq("day", day).not("ip_hash", "like", "t:%");
  const rows = must(res, "getGlobalGenerations") as { generations: number }[];
  return rows.reduce((n, r) => n + r.generations, 0);
}

/** Increment usage for (day, ipHash); returns the new count. Read-modify-write (best effort, not atomic). */
export async function bumpUsage(day: string, ipHash: string, by = 1): Promise<number> {
  const next = (await getUsage(day, ipHash)) + by;
  must(
    await getDb().from("usage").upsert({ day, ip_hash: ipHash, generations: next }, { onConflict: "day,ip_hash" }).select("day"),
    "bumpUsage",
  );
  return next;
}
