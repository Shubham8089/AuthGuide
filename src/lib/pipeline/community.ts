// Step 5: community evidence via Brave site: queries; at most 3 pages; same extractor.
import { z } from "zod";
import type { RunContext } from "./context";
import { extractFromSources } from "./extract";
import { fetchPages } from "./fetch";
import { RANK_SYSTEM, rankUser } from "./prompts";
import type { AppInfo, ExtractedClaim, FetchedSource } from "./types";
import { classifyTier, hostOf, normalizeUrl, siteLabel } from "./util";

export const MAX_COMMUNITY_PAGES = 3;

export function communityQueries(app: AppInfo): string[] {
  const qs = [
    `${app.name} oauth app review site:stackoverflow.com`,
    `${app.name} oauth approval OR verification site:reddit.com`,
    `${app.name} oauth site:github.com`,
  ];
  if (app.communityDomain) qs.push(`${app.name} app review OR oauth site:${app.communityDomain}`);
  return qs;
}

export async function runCommunity(ctx: RunContext, app: AppInfo, alreadyFetched: Set<string>): Promise<{ sources: FetchedSource[]; claims: ExtractedClaim[] }> {
  const cands = new Map<string, { url: string; title: string }>();
  for (const q of communityQueries(app)) {
    try {
      for (const r of await ctx.deps.braveSearch(q, 5)) {
        const tier = classifyTier(r.url, app);
        const key = normalizeUrl(r.url);
        if ((tier === "provider_community" || tier === "dev_community") && !alreadyFetched.has(key) && !cands.has(key)) {
          cands.set(key, { url: r.url, title: r.title });
        }
      }
    } catch (e) {
      await ctx.emit("community", `Search failed (${e instanceof Error ? e.message : "error"})`);
    }
  }
  const all = [...cands.values()];
  if (!all.length) {
    await ctx.emit("community", "No community threads found");
    ctx.notFound.push("Community evidence (approval times, rejection reasons): no relevant threads found");
    return { sources: [], claims: [] };
  }

  let picks = all.slice(0, 5).map((c) => c.url);
  if (all.length > 3) {
    try {
      const res = await ctx.llm({
        model: "extract", system: RANK_SYSTEM, schema: z.object({ urls: z.array(z.string()) }), maxTokens: 600,
        user: rankUser(app, all, 5, "real-world OAuth approval times, rejection reasons, review gotchas; prefer recent threads"),
      });
      const valid = new Set(all.map((c) => c.url));
      const ranked = [...new Set(res.urls.filter((u) => valid.has(u)))];
      if (ranked.length) picks = [...ranked, ...all.map((c) => c.url).filter((u) => !ranked.includes(u))].slice(0, 5);
    } catch { /* keep search order */ }
  }

  const { sources: fetched } = await fetchPages(ctx, app, picks, { announce: false });
  const sources = fetched.slice(0, MAX_COMMUNITY_PAGES);
  if (!sources.length) {
    await ctx.emit("community", "Community pages could not be fetched (blocked or unavailable)");
    ctx.notFound.push("Community evidence: pages found but could not be fetched");
    return { sources: [], claims: [] };
  }
  const { claims } = await extractFromSources(ctx, app, sources);
  const sites = [...new Set(sources.map((s) => siteLabel(hostOf(s.url) ?? s.site)))].join(", ");
  await ctx.emit("community", `Checked ${sources.length} community thread${sources.length === 1 ? "" : "s"} (${sites}), ${claims.length} facts`);
  return { sources, claims };
}
