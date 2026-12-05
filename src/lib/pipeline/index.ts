// Pipeline orchestrator (specs §12). runPipeline(jobId, query) writes job_events at each step.
import { BudgetExceeded } from "./budget";
import { RunContext } from "./context";
import { discoverUrls } from "./discover";
import { defaultDeps } from "./deps";
import { extractFromSources } from "./extract";
import { fetchPages, persistSources } from "./fetch";
import { resolveApp } from "./resolve";
import { runCommunity } from "./community";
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
    const urls = await discoverUrls(ctx, app);
    const fetched = await fetchPages(ctx, app, urls);
    official.push(...fetched.sources);
    fetched.failed.forEach((u) => ctx.notFound.push(`Could not fetch ${u}`));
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

    // 5. Community (optional; skipped when time/budget is short or nothing official was read)
    let all = [...official];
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
