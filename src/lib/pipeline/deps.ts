import type { Deps, Store, AppRecord } from "./types";

/** Real implementations (Agent A's modules), loaded lazily so tests never import them. */
export async function defaultDeps(): Promise<Deps> {
  const [llm, search, fetcher, quotes, confidence, dbMod] = await Promise.all([
    import("../llm"), import("../search"), import("../fetcher"), import("../quotes"), import("../confidence"), import("../db"),
  ]);
  const db = dbMod as unknown as Record<string, (...a: any[]) => Promise<any>>;
  const store: Store = {
    getAppBySlug: (slug) => db.getAppBySlug(slug) as Promise<AppRecord | null>,
    upsertApp: (patch) => db.upsertApp(patch),
    insertSources: (appId, rows) => db.insertSources(appId, rows),
    replaceClaims: (appId, claims) => db.replaceClaims(appId, claims),
    addJobEvent: (jobId, step, message, data) => db.addJobEvent(jobId, step, message, data),
    updateJob: (jobId, patch) => db.updateJob(jobId, patch),
  };
  return {
    callJSON: llm.callJSON as Deps["callJSON"],
    braveSearch: search.braveSearch,
    safeFetch: fetcher.safeFetch,
    verifyQuote: quotes.verifyQuote,
    scoreClaim: confidence.scoreClaim as Deps["scoreClaim"],
    store,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: Date.now,
  };
}
