// Step 1: resolve the user's query to an app (name, site, docs root) or a fresh cache hit.
import { z } from "zod";
import type { RunContext } from "./context";
import { RESOLVE_SYSTEM, resolveUser } from "./prompts";
import type { AppInfo, AppRecord } from "./types";
import { hostOf, registrableDomain, slugify } from "./util";

const ResolveOut = z.object({
  found: z.boolean(),
  name: z.string(),
  slug: z.string(),
  website: z.string().nullable(),
  docsRoot: z.string().nullable(),
  category: z.string().nullable(),
  summary: z.string(),
  officialDomains: z.array(z.string()).default([]),
  communityDomain: z.string().nullable().default(null),
});

export const CACHE_DAYS = 30;

export interface ParsedQuery { kind: "url" | "name"; name: string; domain: string | null; slugs: string[] }

export function parseQuery(query: string): ParsedQuery {
  const q = query.trim();
  const looksLikeUrl = /^https?:\/\//i.test(q) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q);
  if (looksLikeUrl) {
    const host = hostOf(/^https?:\/\//i.test(q) ? q : `https://${q}`);
    if (host) {
      const domain = registrableDomain(host);
      const sld = domain.split(".")[0];
      const first = host.split(".")[0];
      const slugs = [...new Set([slugify(sld), slugify(first)])].filter((s) => s && !["www", "docs", "developer", "developers", "api"].includes(s));
      return { kind: "url", name: sld.charAt(0).toUpperCase() + sld.slice(1), domain, slugs };
    }
  }
  return { kind: "name", name: q, domain: null, slugs: [slugify(q)] };
}

export function isFresh(app: AppRecord | null, nowMs: number): app is AppRecord {
  if (!app || app.status !== "ready" || !app.last_researched_at) return false;
  return nowMs - new Date(app.last_researched_at).getTime() < CACHE_DAYS * 86_400_000;
}

export type ResolveResult =
  | { cached: true; app: AppRecord }
  | { cached: false; app: AppInfo; previousStatus: string | null };

/** User supplied the website: skip the search + LLM guess and build the app straight from the domain. */
async function resolveFromWebsite(ctx: RunContext, query: string, website: string, parsed: ParsedQuery, force: boolean): Promise<ResolveResult> {
  const { store, now } = ctx.deps;
  const host = hostOf(website) ?? website;
  const name = parsed.kind === "url" ? parsed.name : query.trim();
  const slug = slugify(parsed.kind === "url" ? parsed.slugs[0] ?? name : name) || "app";
  if (!force) {
    const hit = await store.getAppBySlug(slug);
    if (isFresh(hit, now())) return { cached: true, app: hit };
  }
  const existing = await store.getAppBySlug(slug);
  const info: Omit<AppInfo, "id"> = {
    slug, name, website, docsRoot: null, category: null, summary: `${name} (${host})`,
    officialDomains: [registrableDomain(host)], communityDomain: null, userWebsite: true,
  };
  const row = await store.upsertApp({ slug, name, website, docs_root: null, summary: info.summary, status: "researching" });
  await ctx.emit("resolve", `Using ${host} as the official site for ${name}`, { slug, website });
  return { cached: false, app: { id: row.id, ...info }, previousStatus: existing?.status ?? null };
}

export async function resolveApp(ctx: RunContext, query: string, force = false, userSite?: string | null): Promise<ResolveResult> {
  const { store, braveSearch, now } = ctx.deps;
  const parsed = parseQuery(query);
  if (userSite) return resolveFromWebsite(ctx, query, userSite, parsed, force);

  if (!force) {
    for (const slug of parsed.slugs) {
      const hit = await store.getAppBySlug(slug);
      if (isFresh(hit, now())) return { cached: true, app: hit };
    }
  }

  let results: Awaited<ReturnType<typeof braveSearch>> = [];
  try {
    results = await braveSearch(`"${parsed.domain ?? parsed.name}" developer API OAuth documentation`, 10);
  } catch (e) {
    await ctx.emit("resolve", `Search unavailable (${e instanceof Error ? e.message : "error"}); continuing with the name only`);
  }

  let out: z.infer<typeof ResolveOut> | null = null;
  if (results.length) {
    try {
      out = await ctx.llm({ model: "extract", system: RESOLVE_SYSTEM, user: resolveUser(query, results), schema: ResolveOut, maxTokens: 800 });
    } catch (e) {
      await ctx.emit("resolve", `Could not auto-identify the product (${e instanceof Error ? e.message : "error"})`);
    }
  }

  const slug = slugify(out?.slug || out?.name || parsed.slugs[0] || parsed.name) || "app";
  const identified = !!out?.found && !!(out.website || out.docsRoot);
  const website = identified ? out!.website : parsed.domain ? `https://${parsed.domain}` : null;
  const info: Omit<AppInfo, "id"> = {
    slug,
    name: out?.name?.trim() || parsed.name,
    website,
    docsRoot: identified ? out!.docsRoot : null,
    category: out?.category ?? null,
    summary: identified ? out!.summary : "Could not identify an official developer site",
    officialDomains: (out?.officialDomains ?? []).map((d) => hostOf(/^https?:/.test(d) ? d : `https://${d}`) ?? d),
    communityDomain: out?.communityDomain ?? null,
  };

  if (!force && slug !== parsed.slugs[0]) {
    const hit = await store.getAppBySlug(slug);
    if (isFresh(hit, now())) return { cached: true, app: hit };
  }
  const existing = await store.getAppBySlug(slug);

  const row = await store.upsertApp({
    slug: info.slug, name: info.name, website: info.website, docs_root: info.docsRoot,
    category: info.category, summary: info.summary, status: "researching",
  });

  const docsHost = info.docsRoot ? hostOf(info.docsRoot) : null;
  await ctx.emit(
    "resolve",
    identified
      ? `Identified ${info.name}${info.category ? ` (${info.category})` : ""} - docs at ${docsHost ?? info.website}`
      : `Could not identify an official developer site for "${query}"; falling back to community sources only`,
    { slug: info.slug, website: info.website, docsRoot: info.docsRoot },
  );
  return { cached: false, app: { id: row.id, ...info }, previousStatus: existing?.status ?? null };
}
