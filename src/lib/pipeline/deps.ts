import { makeProbeFn } from "../probes";
import type { Deps, Store, AppRecord } from "./types";

/** Real implementations (Agent A's modules), loaded lazily so tests never import them. */
export async function defaultDeps(): Promise<Deps> {
  const [llm, search, fetcher, quotes, confidence, dbMod] = await Promise.all([
    import("../llm"), import("../search"), import("../fetcher"), import("../quotes"), import("../confidence"), import("../db"),
  ]);
  const db = dbMod;
  const store: Store = {
    getAppBySlug: (slug) => db.getAppBySlug(slug) as unknown as Promise<AppRecord | null>,
    upsertApp: (patch) => db.upsertApp(patch as unknown as Parameters<typeof db.upsertApp>[0]),
    insertSources: async (appId, rows) => { await db.insertSources(appId, rows); },
    replaceClaims: (appId, claims) => db.replaceClaims(appId, claims),
    addJobEvent: async (jobId, step, message, data) => { await db.addJobEvent(jobId, step, message, data); },
    updateJob: (jobId, patch) => db.updateJob(jobId, patch as Parameters<typeof db.updateJob>[1]),
    getGuide: async (id) => { const r = await db.getGuide(id); return r ? { id: r.guide.id, app_id: r.guide.app_id, guide: r.guide.guide } : null; },
    updateGuide: (id, guide) => db.updateGuide(id, guide),
  };
  return {
    callJSON: llm.callJSON as Deps["callJSON"],
    braveSearch: search.braveSearch,
    safeFetch: fetcher.safeFetch,
    verifyQuote: quotes.verifyQuote,
    probe: makeProbeFn(),
    scoreClaim: confidence.scoreClaim as Deps["scoreClaim"],
    store,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: Date.now,
  };
}
