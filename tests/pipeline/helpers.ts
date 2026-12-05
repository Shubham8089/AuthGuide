import type { z } from "zod";
import { scoreClaim } from "../../src/lib/confidence";
import { verifyQuote } from "../../src/lib/quotes";
import type { AppRecord, Deps, Store } from "../../src/lib/pipeline/types";

export interface Mem {
  apps: Map<string, AppRecord & Record<string, unknown>>;
  sources: { appId: string; rows: any[] }[];
  claims: Map<string, any[]>;
  events: { jobId: string; step: string; message: string; data?: unknown }[];
  jobs: Map<string, Record<string, unknown>>;
}

export function memStore(seed: Partial<AppRecord>[] = []): Store & { mem: Mem } {
  const mem: Mem = { apps: new Map(), sources: [], claims: new Map(), events: [], jobs: new Map() };
  for (const a of seed) mem.apps.set(a.slug!, { id: `id-${a.slug}`, name: a.slug!, status: "pending", ...a } as any);
  return {
    mem,
    async getAppBySlug(slug) { return (mem.apps.get(slug) as AppRecord) ?? null; },
    async upsertApp(patch) {
      const prev = mem.apps.get(patch.slug) ?? { id: `id-${patch.slug}`, slug: patch.slug, name: patch.slug, status: "pending" };
      const next = { ...prev, ...patch } as any;
      mem.apps.set(patch.slug, next);
      return { id: next.id, slug: next.slug };
    },
    async insertSources(appId, rows) { mem.sources.push({ appId, rows }); },
    async replaceClaims(appId, claims) { mem.claims.set(appId, claims); },
    async addJobEvent(jobId, step, message, data) { mem.events.push({ jobId, step, message, data }); },
    async updateJob(jobId, patch) { mem.jobs.set(jobId, { ...(mem.jobs.get(jobId) ?? {}), ...patch }); },
  };
}

export type LlmHandler = (opts: { system: string; user: string; model: string }) => unknown;

/** Fake Anthropic: validates the handler's output with the caller's schema exactly like lib/llm.ts. */
export function fakeCallJSON(handler: LlmHandler, costPerCall = 0.001, calls: { model: string; system: string; user: string }[] = []): Deps["callJSON"] {
  return (async (opts: { model: string; system: string; user: string; schema: z.ZodType<any> }) => {
    calls.push({ model: opts.model, system: opts.system, user: opts.user });
    const raw = handler({ system: opts.system, user: opts.user, model: opts.model });
    return { data: opts.schema.parse(raw), costUsd: costPerCall };
  }) as Deps["callJSON"];
}

export function makeDeps(over: Partial<Deps> & { store: Store }): Deps {
  return {
    callJSON: fakeCallJSON(() => ({})),
    braveSearch: async () => [],
    safeFetch: async (url) => ({ url, status: 404, contentMd: "", title: null, publishedAt: null }),
    verifyQuote,
    scoreClaim: scoreClaim as Deps["scoreClaim"],
    sleep: async () => undefined,
    now: Date.now,
    ...over,
  };
}

export const kind = (system: string) =>
  system.includes("identify which company") ? "resolve"
  : system.includes("rank candidate web pages") ? "rank"
  : system.includes("extract atomic") ? "extract"
  : system.includes("synthesizer for AuthGuide") ? "synth"
  : system.includes("tailor an evidence-backed") ? "tailor" : "other";

export const GUIDE_DRAFT = (keys: string[]) => ({
  verdict: { difficulty: "easy", headline: "Easy - private app, no review", buildEffort: "1-3 days", approvalWait: "None", costSummary: "Free", recommendation: "Use the unpublished app.", claimKeys: keys.slice(0, 1) },
  whatChangesThis: ["If you publish, review applies"],
  steps: [{ order: 1, title: "Create the app", detail: "Open the console.", owner: "developer", effort: "15 min", waitTime: null, claimKeys: keys.slice(0, 1) }],
  scopes: { recommended: [], avoid: [], claimKeys: [] },
  requirements: [], blockers: [],
  alternatives: [{ kind: "api_key", title: "Use an API key", whenItFits: "Single workspace", tradeoffs: ["No multi-tenant"], setupTime: "5 min", claimKeys: keys.slice(1, 2) }],
  agentHelp: { agentCanDo: [{ task: "Draft the precheck", artifactId: "precheck" }], youMustDo: ["Submit the app"] },
  artifacts: [{ id: "precheck", title: "Precheck", contentMd: "- [ ] HTTPS links" }],
  unknowns: [],
});
