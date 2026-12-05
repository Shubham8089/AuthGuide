import { describe, expect, it } from "vitest";
import { DraftError, generateDraft, stripUnknownCitations } from "../../src/lib/pipeline/drafts";
import { RunContext } from "../../src/lib/pipeline/context";
import { fakeCallJSON, GUIDE_DRAFT, makeDeps, memStore } from "./helpers";
import { cleanArtifacts } from "../../src/lib/pipeline/drafts";

const claim = (key: string) => ({ key, section: key.split(".")[0], statement: `Statement for ${key}`, claimType: "hard_fact", confidence: "high", confidenceReasons: [], evidence: [], conflict: false, tested: false });

function setup(calls: any[] = []) {
  const store: any = memStore();
  const guide = {
    ...GUIDE_DRAFT(["limits.cap"]), appSlug: "attio", intake: null, generatedAt: "x", artifacts: [],
    verdict: { ...GUIDE_DRAFT(["limits.cap"]).verdict, confidence: "high" },
    alternatives: [],
  };
  store.mem.apps.set("attio", { id: "id-attio", slug: "attio", name: "Attio", status: "ready", default_guide: guide, fact_base: { claims: [claim("limits.cap"), claim("timeline.wait")] } });
  const tailored = { ...guide, intake: { audience: "x" }, artifacts: [] };
  const rows = new Map<string, any>([["g1", { id: "g1", app_id: "id-attio", guide: tailored }], ["g2", { id: "g2", app_id: "other", guide: tailored }]]);
  store.getGuide = async (id: string) => rows.get(id) ?? null;
  store.updateGuide = async (id: string, g: any) => { rows.get(id).guide = g; };
  const deps = makeDeps({ store, callJSON: fakeCallJSON(() => ({ contentMd: "- Cap [limits.cap]\n- Bad [made.up]" }), 0.01, calls) });
  return { store, deps, rows };
}

describe("generateDraft", () => {
  it("one call, strips unknown citations, caches in default guide, second call is free", async () => {
    const calls: any[] = [];
    const { store, deps } = setup(calls);
    const r = await generateDraft("attio", "precheck", undefined, { deps });
    expect(calls).toHaveLength(1);
    expect(r.artifact).toMatchObject({ id: "precheck", title: "Pre-submission checklist" });
    expect(r.artifact.contentMd).toContain("[limits.cap]");
    expect(r.artifact.contentMd).not.toContain("made.up");
    expect(store.mem.apps.get("attio").default_guide.artifacts.map((a: any) => a.id)).toEqual(["precheck"]);
    const again = await generateDraft("attio", "precheck", undefined, { deps, allow: async () => false });
    expect(again.cached).toBe(true);
    expect(calls).toHaveLength(1);
  });
  it("caches in the tailored guide when guideId is given; rejects foreign guides", async () => {
    const { deps, rows, store } = setup();
    await generateDraft("attio", "scope_map", "g1", { deps });
    expect(rows.get("g1").guide.artifacts.map((a: any) => a.id)).toEqual(["scope_map"]);
    expect(store.mem.apps.get("attio").default_guide.artifacts).toEqual([]);
    await expect(generateDraft("attio", "scope_map", "g2", { deps })).rejects.toMatchObject({ code: "not_found" });
    await expect(generateDraft("attio", "scope_map", "nope", { deps })).rejects.toMatchObject({ code: "not_found" });
  });
  it("validates ids, app, and rate limit (only when the model is needed)", async () => {
    const { deps } = setup();
    await expect(generateDraft("attio", "malware", undefined, { deps })).rejects.toBeInstanceOf(DraftError);
    await expect(generateDraft("nope", "precheck", undefined, { deps })).rejects.toMatchObject({ code: "not_found" });
    await expect(generateDraft("attio", "precheck", undefined, { deps, allow: async () => false })).rejects.toMatchObject({ code: "rate_limited" });
  });
  it("stripUnknownCitations keeps valid keys only", () => {
    expect(stripUnknownCitations("a [x.y] b [z.w] [YOUR APP]", new Set(["x.y"]))).toBe("a [x.y] b  [YOUR APP]");
  });
});

describe("agentCanDo links and LLM timeout", () => {
  it("cleanArtifacts nulls ids outside the spec set", () => {
    const g: any = { agentHelp: { agentCanDo: [{ task: "a", artifactId: "precheck" }, { task: "b", artifactId: "x" }, { task: "c", artifactId: null }] } };
    expect(cleanArtifacts(g).agentHelp.agentCanDo.map((t: any) => t.artifactId)).toEqual(["precheck", null, null]);
  });
  it("RunContext passes a timeout capped by the hard limit", async () => {
    let seen: number | undefined;
    const deps = makeDeps({ store: memStore(), callJSON: (async (o: any) => { seen = o.timeoutMs; return { data: o.schema.parse({}), costUsd: 0 }; }) as any });
    const ctx = new RunContext("j", deps, { maxMs: 95_000, hardMs: 95_000 });
    await ctx.llm({ model: "synth", system: "s", user: "u", schema: (await import("zod")).z.object({}), maxTokens: 10 });
    expect(seen).toBeLessThanOrEqual(95_000);
    expect(seen).toBeGreaterThan(90_000);
  });
});
