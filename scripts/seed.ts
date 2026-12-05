/**
 * Seed the library by running the research pipeline.
 *
 *   pnpm seed                         # Attio, Jira, Google Drive, LinkedIn (local: needs .env.local)
 *   pnpm seed "Slack" "Notion"        # specific apps
 *   pnpm seed "Pactbase=pactbase.in"  # "Name=website": skips LLM guessing, researches that domain
 *   pnpm seed --force                 # bypass the 30-day cache and re-research
 *   pnpm seed --remote https://authguide.vercel.app [apps...]   # POST /api/generate on a deployed URL and poll
 */
import { existsSync } from "node:fs";

const DEFAULT_APPS = ["Attio", "Jira", "Google Drive", "LinkedIn"];

/** "Name" or "Name=website" -> { name, website? } */
export function parseApp(arg: string): { name: string; website?: string } {
  const i = arg.indexOf("=");
  if (i < 0) return { name: arg.trim() };
  return { name: arg.slice(0, i).trim(), website: arg.slice(i + 1).trim() || undefined };
}
const POLL_MS = 1500;
const MAX_WAIT_MS = 6 * 60_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv: string[]) {
  const apps: string[] = [];
  let remote: string | null = null;
  let force = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--remote") remote = (argv[++i] ?? "").replace(/\/+$/, "");
    else if (a === "--force") force = true;
    else if (a === "-h" || a === "--help") { console.log("usage: seed [--force] [--remote <baseUrl>] [Name | Name=website ...]"); process.exit(0); }
    else apps.push(a);
  }
  if (remote === "") throw new Error("--remote requires a base URL");
  return { apps: (apps.length ? apps : DEFAULT_APPS).map(parseApp), remote, force };
}

function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    if (existsSync(f)) { try { process.loadEnvFile(f); } catch { /* ignore */ } }
  }
}

interface JobEvent { id: number; step: string; message: string }
const printEvent = (e: JobEvent) => console.log(`  [${e.step}] ${e.message}`);

async function seedLocal(query: string, force: boolean, website?: string) {
  const db = await import("../src/lib/db");
  const { runPipeline } = await import("../src/lib/pipeline");
  const { normalizeWebsite } = await import("../src/lib/pipeline/website");
  const site = website ? normalizeWebsite(website) : null;
  if (website && !site) throw new Error(`invalid website "${website}"`);
  const job = await db.createJob(site ? `${query} | ${site.replace(/^https:\/\//, "")}` : query);
  let last = 0;
  const flush = async () => {
    const j = await db.getJob(job.id, last);
    for (const e of j?.events ?? []) { printEvent(e); last = Math.max(last, e.id); }
    return j;
  };
  const timer = setInterval(() => { flush().catch(() => undefined); }, POLL_MS);
  try { await runPipeline(job.id, query, { force, website: site }); }
  finally { clearInterval(timer); }
  const j = await flush();
  if (j?.job.status === "failed") throw new Error(j.job.error ?? "pipeline failed");
  const slug = j?.appSlug ?? null;
  if (slug) {
    const app = await db.getAppBySlug(slug);
    if (app) await db.upsertApp({ slug, name: app.name, is_seeded: true });
  }
  return slug;
}

async function seedRemote(base: string, query: string, website?: string) {
  const res = await fetch(`${base}/api/generate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(website ? { query, website } : { query }) });
  const body = (await res.json().catch(() => ({}))) as { jobId?: string; slug?: string; error?: { message?: string } };
  if (!res.ok) throw new Error(`generate failed (${res.status}): ${body.error?.message ?? "unknown"}`);
  if (body.slug && !body.jobId) { console.log(`  cache hit: ${base}/apps/${body.slug}`); return body.slug; }
  const started = Date.now();
  let after = 0;
  while (Date.now() - started < MAX_WAIT_MS) {
    const r = await fetch(`${base}/api/jobs/${body.jobId}?after=${after}`);
    const j = (await r.json()) as { status: string; appSlug?: string | null; error?: string | null; events: JobEvent[] };
    for (const e of j.events ?? []) { printEvent(e); after = Math.max(after, e.id); }
    if (j.status === "done") return j.appSlug ?? null;
    if (j.status === "failed") throw new Error(j.error ?? "job failed");
    await sleep(POLL_MS);
  }
  throw new Error("timed out waiting for job");
}

async function main() {
  const { apps, remote, force } = parseArgs(process.argv.slice(2));
  if (!remote) loadEnv();
  const failures: string[] = [];
  for (const { name: app, website } of apps) {
    console.log(`\n== ${app}${website ? ` [${website}]` : ""} ${remote ? `(remote ${remote})` : "(local)"}`);
    const t = Date.now();
    try {
      const slug = remote ? await seedRemote(remote, app, website) : await seedLocal(app, force, website);
      console.log(`  done in ${((Date.now() - t) / 1000).toFixed(0)}s${slug ? ` -> /apps/${slug}` : ""}`);
    } catch (e) {
      failures.push(app);
      console.error(`  FAILED: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (remote && !failures.length) console.log("\nNote: remote mode cannot set is_seeded; set it in the DB if needed.");
  if (failures.length) { console.error(`\nFailed: ${failures.join(", ")}`); process.exit(1); }
}

main().catch((e) => { console.error(e); process.exit(1); });
