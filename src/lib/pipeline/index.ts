// Pipeline orchestrator (specs §12). runPipeline(jobId, query) writes job_events at each step.
import { BudgetExceeded } from "./budget";
import { RunContext } from "./context";
import { discoverFeeUrls, discoverUrls, requiredUrls } from "./discover";
import { detectQuickFactClaims } from "./detect";
import { authorizeUrlFromClaims, observationsToExtracted, runProbes } from "../probes";
import { defaultDeps } from "./deps";
import { extractFromSources } from "./extract";
import { fetchPages, persistSources } from "./fetch";
import { classifyTier, normalizeUrl } from "./util";
import { resolveApp } from "./resolve";
import { runCommunity } from "./community";
import { composioClaim } from "./composio";
import { synthesize } from "./synthesize";
import { persistResult, verifyAndScore } from "./verify";
import type { Deps, FetchedSource } from "./types";
import { addAuthPage, authHintOf, AUTH_HINT_LABEL, newAuthSignals } from "./website";

export { tailorGuide, TailorError } from "./tailor";
export { generateDraft, DraftError } from "./drafts";
export { normalizeIntake, intakeHash } from "./util";
export { CORE_QUESTIONS } from "./questions";
export { MAX_MS, MAX_USD } from "./budget";

export interface RunOptions { deps?: Deps; /** bypass the 30-day cache (used by seeding / re-research) */ force?: boolean; /** user-supplied official website (https://domain); skips LLM guessing */ website?: string | null }

const isBudgetError = (e: unknown) => e instanceof BudgetExceeded || (e instanceof Error && e.name === "BudgetExceededError");

export async function runPipeline(jobId: string, query: string, opts: RunOptions = {}): Promise<void> {
  const deps = opts.deps ?? (await defaultDeps());
  const ctx = new RunContext(jobId, deps);
  const startedAt = new Date().toISOString();
  let appId: string | null = null;
  let restoreStatus: string | null | undefined;
  let appSlug: string | null = null;
  let appName = "";

  const finish = (status: "done" | "failed", error?: string) =>
    deps.store.updateJob(jobId, {
      status, error: error ?? null, cost_usd: +ctx.budget.spent.toFixed(4), app_id: appId, finished_at: new Date().toISOString(),
    }).catch((e) => console.warn("updateJob failed", e));

  try {
    await deps.store.updateJob(jobId, { status: "running", started_at: startedAt });

    // 1. Resolve
    const r = await resolveApp(ctx, query, opts.force, opts.website);
    if (r.cached) {
      appId = r.app.id;
      await ctx.emit("resolve", `${r.app.name} was researched recently - using the saved guide`, { slug: r.app.slug, cached: true });
      await ctx.emit("done", "Guide ready (cache hit)", { slug: r.app.slug });
      await finish("done");
      return;
    }
    const app = r.app;
    appId = app.id;
    appSlug = app.slug;
    appName = app.name;
    restoreStatus = r.previousStatus;

    // 2. Discover + 3. Fetch
    const official: FetchedSource[] = [];
    const picked = await discoverUrls(ctx, app);
    const fee = ctx.budget.canStartOptional() ? await discoverFeeUrls(ctx, app) : [];
    const extra = [...requiredUrls(app), ...fee];
    const seen = new Set(picked.map(normalizeUrl));
    const urls = [...picked, ...extra.filter((u) => { const k = normalizeUrl(u); if (seen.has(k)) return false; seen.add(k); return true; })];
    const optionalUrls = new Set(requiredUrls(app).map(normalizeUrl)); // homepage and /pricing may legitimately 404
    const fetched = await fetchPages(ctx, app, urls);
    official.push(...fetched.sources);
    fetched.failed.filter((u) => !optionalUrls.has(normalizeUrl(u))).forEach((u) => ctx.notFound.push(`Could not fetch ${u}`));
    await persistSources(ctx, app, official);
    if (app.userWebsite) {
      const sig = (app.authSignals ??= newAuthSignals());
      for (const s of official) addAuthPage(sig, s.url, s.contentMd);
      app.authHint = authHintOf(sig);
      await ctx.emit("discover", `Auth methods found: ${AUTH_HINT_LABEL[app.authHint]}`, { authHint: app.authHint });
    }

    // 4. Extract
    const ex = await extractFromSources(ctx, app, official);
    let claims = ex.claims;
    ex.skipped.forEach((u) => ctx.notFound.push(`Facts from ${u} could not be extracted`));
    await ctx.emit("extract", `Extracted ${claims.length} facts from ${official.length} pages`);

    // 4b. Deterministic sign-up / sandbox / free-tier hits (exact verified quotes) from all official pages.
    const detected = detectQuickFactClaims(official, deps.verifyQuote);
    claims = [...claims, ...detected];
    if (detected.length) await ctx.emit("extract", `Keyword scan found ${detected.length} sign-up, sandbox or free-tier hits`);

    // 4c. Tested probes: well-known OAuth metadata + a fake-client authorize request (official domains only, max 3 requests).
    const probeSources: FetchedSource[] = [];
    if (deps.probe && ctx.budget.canStartOptional()) {
      try {
        const isOfficialUrl = (u: string) => classifyTier(u, app) === "official";
        const base = app.website ?? app.docsRoot;
        const authUrl = authorizeUrlFromClaims(claims, isOfficialUrl);
        const origin = authUrl ? new URL(authUrl).origin : base ? new URL(base).origin : null;
        const obs = await runProbes({ probe: deps.probe, origin, claims, isOfficialUrl, now: () => new Date(deps.now()) });
        const p = observationsToExtracted(obs);
        claims = [...claims, ...p.claims];
        probeSources.push(...p.sources);
        if (obs.length) await ctx.emit("extract", `Tested ${obs.length} endpoint${obs.length === 1 ? "" : "s"} on official domains`);
      } catch (e) {
        await ctx.emit("extract", `Probes skipped (${e instanceof Error ? e.message : "error"})`);
      }
    }
    await persistSources(ctx, app, probeSources);

    // 5. Community (optional; skipped when time/budget is short or nothing official was read)
    let all = [...official, ...probeSources];
    if (ctx.budget.canStartOptional()) {
      try {
        const c = await runCommunity(ctx, app, new Set(official.map((s) => s.url)));
        await persistSources(ctx, app, c.sources);
        all = [...all, ...c.sources];
        claims = [...claims, ...c.claims];
      } catch (e) {
        if (!isBudgetError(e)) await ctx.emit("community", `Community step failed (${e instanceof Error ? e.message : "error"}); continuing`);
      }
    } else {
      await ctx.emit("community", "Skipped community search to stay within the run budget");
      ctx.notFound.push("Community evidence skipped (run budget)");
    }

    // 5b. Composio managed-auth directory (third-party vendor page; adds alternatives.managed_oauth_composio only if listed)
    if (ctx.budget.canStartOptional()) {
      try {
        const cz = await composioClaim(ctx, app);
        if (cz) { await persistSources(ctx, app, [cz.source]); all = [...all, cz.source]; claims = [...claims, cz]; }
      } catch { /* optional */ }
    }

    // 6. Synthesize
    if (ctx.budget.exhausted) {
      const why = ctx.budget.elapsedMs >= ctx.budget.maxMs ? "240 s time budget" : "$0.60 cost budget";
      ctx.notFound.push(`Research stopped early: ${why} reached; remaining questions were not investigated`);
      await ctx.emit("synthesize", `Run ${why} reached; saving a partial guide`);
    }
    await ctx.emit("synthesize", `Cross-checking ${claims.length} facts and writing the guide`);
    const synth = await synthesize(ctx, app, claims, all);
    if (synth.partial) await ctx.emit("synthesize", "Partial result: " + (synth.factBaseParts.notFound.at(-1) ?? "limited evidence"));

    // 7. Verify (programmatic) + persist
    const v = verifyAndScore(ctx, synth.claims, synth.guide, all);
    await persistResult(ctx, app, v, { authMethods: synth.factBaseParts.authMethods, notFound: synth.factBaseParts.notFound, followups: synth.followups, sources: all });
    await ctx.emit("verify", `Verified ${v.quotesVerified}/${v.quotesChecked} quotes against sources. Guide ready.`, {
      quotesChecked: v.quotesChecked, quotesVerified: v.quotesVerified, droppedEvidence: v.droppedEvidence, costUsd: +ctx.budget.spent.toFixed(4),
    });
    await ctx.emit("done", "Guide ready", { slug: app.slug });
    await finish("done");
  } catch (e) {
    const msg = isBudgetError(e) ? `Stopped: ${(e as Error).message}` : e instanceof Error ? e.message : "Unknown error";
    console.error(JSON.stringify({ evt: "pipeline_error", jobId, message: msg }));
    await ctx.emit("error", msg);
    // keep previous data: a failed re-research must not leave a ready app stuck in 'researching'
    if (appSlug && restoreStatus !== undefined) {
      await deps.store.upsertApp({ slug: appSlug, name: appName, status: restoreStatus === "ready" ? "ready" : "failed" }).catch(() => undefined);
    }
    await finish("failed", msg);
  }
}
