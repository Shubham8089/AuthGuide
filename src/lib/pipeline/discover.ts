// Step 2: build a candidate URL list (llms.txt, sitemap, Brave) and rank the best 10 official pages.
import { z } from "zod";
import type { RunContext } from "./context";
import { RANK_SYSTEM, rankUser } from "./prompts";
import type { AppInfo } from "./types";
import { classifyTier, hostOf, normalizeUrl } from "./util";

export const KEYWORDS = /oauth|auth|scope|permission|app[- ]review|review|verification|verify|publish|marketplace|app[- ]store|listing|rate[- ]limit|webhook|api[- ]key|token|security|privacy|install|developer[- ]console|getting[- ]started/i;
export const CANDIDATE_CAP = 25;
export const FETCH_TOP = 10;

export interface Candidate { url: string; title: string }

const score = (c: Candidate) => (c.url + " " + c.title).match(new RegExp(KEYWORDS.source, "gi"))?.length ?? 0;

/** Parse markdown links and bare URLs from llms.txt / sitemap text. */
export function parseLinks(text: string, base: string): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const add = (href: string, title: string) => {
    try {
      const u = new URL(href.trim(), base);
      if (u.protocol !== "https:") return;
      u.hash = "";
      const url = u.toString();
      if (!seen.has(url)) { seen.add(url); out.push({ url, title: title.trim() }); }
    } catch { /* ignore */ }
  };
  for (const m of text.matchAll(/\[([^\]]*)\]\(([^)\s]+)\)/g)) add(m[2], m[1]);
  for (const m of text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) add(m[1], "");
  for (const m of text.matchAll(/https:\/\/[^\s<>"')\]]+/g)) add(m[0], "");
  return out;
}

async function tryFetchList(ctx: RunContext, url: string): Promise<Candidate[]> {
  try {
    const r = await ctx.deps.safeFetch(url);
    if (r.status >= 400 || !r.contentMd || r.contentMd.length < 40) return [];
    return parseLinks(r.contentMd, url);
  } catch { return []; }
}

export async function discoverUrls(ctx: RunContext, app: AppInfo): Promise<string[]> {
  const cands = new Map<string, Candidate>();
  const add = (c: Candidate) => { const k = normalizeUrl(c.url); if (!cands.has(k)) cands.set(k, c); };
  const isOfficial = (u: string) => classifyTier(u, app) === "official";

  // 1. llms.txt
  const origins = [...new Set([app.docsRoot, app.website].filter(Boolean).map((u) => new URL(u!).origin))];
  let fromLlms = 0;
  for (const o of origins) {
    for (const c of await tryFetchList(ctx, `${o}/llms.txt`)) {
      if (isOfficial(c.url) && KEYWORDS.test(c.url + " " + c.title)) { add(c); fromLlms++; }
    }
  }
  if (fromLlms) await ctx.emit("discover", `Found docs index (llms.txt) with ${fromLlms} relevant pages`);

  // 2. sitemap when no llms.txt
  if (!fromLlms) {
    for (const o of origins.slice(0, 2)) {
      for (const c of await tryFetchList(ctx, `${o}/sitemap.xml`)) {
        if (isOfficial(c.url) && KEYWORDS.test(c.url)) add(c);
      }
      if (cands.size) break;
    }
  }

  // 3. Brave queries
  const docsDomain = (app.docsRoot && hostOf(app.docsRoot)) || (app.website && hostOf(app.website)) || null;
  const queries = [
    ...(docsDomain ? [`site:${docsDomain} oauth`, `site:${docsDomain} scopes`, `site:${docsDomain} app review OR verification OR publish OR marketplace`] : []),
    `${app.name} oauth app approval process`,
    `${app.name} api key authentication`,
  ];
  for (const q of queries) {
    try {
      for (const r of await ctx.deps.braveSearch(q, 5)) {
        if (isOfficial(r.url)) add({ url: r.url, title: r.title });
      }
    } catch (e) {
      await ctx.emit("discover", `Search failed for "${q}" (${e instanceof Error ? e.message : "error"})`);
    }
  }

  // Always keep the docs root / website as a last-resort page
  if (cands.size === 0) {
    for (const u of [app.docsRoot, app.website]) if (u) add({ url: u, title: app.name });
  }

  const all = [...cands.values()].sort((a, b) => score(b) - score(a)).slice(0, CANDIDATE_CAP);
  if (all.length === 0) {
    await ctx.emit("discover", "No candidate documentation pages found");
    return [];
  }

  let picked: string[] = [];
  if (all.length > FETCH_TOP) {
    try {
      const res = await ctx.llm({
        model: "extract", system: RANK_SYSTEM, schema: z.object({ urls: z.array(z.string()) }), maxTokens: 800,
        user: rankUser(app, all, FETCH_TOP, "OAuth app registration, scopes, review/approval, limits, requirements"),
      });
      const valid = new Set(all.map((c) => c.url));
      picked = [...new Set(res.urls.filter((u) => valid.has(u)))].slice(0, FETCH_TOP);
    } catch { /* heuristic fallback below */ }
  }
  for (const c of all) { if (picked.length >= FETCH_TOP) break; if (!picked.includes(c.url)) picked.push(c.url); }
  picked = picked.slice(0, FETCH_TOP);

  await ctx.emit("discover", `Found ${all.length} candidate pages, fetching the ${picked.length} most relevant`, { urls: picked });
  return picked;
}
