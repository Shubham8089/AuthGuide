// Step 2: build a candidate URL list (llms.txt, sitemap, Brave) and rank the best 10 official pages.
import { z } from "zod";
import type { RunContext } from "./context";
import { RANK_SYSTEM, rankUser } from "./prompts";
import type { AppInfo } from "./types";
import { classifyTier, hostOf, normalizeUrl } from "./util";
import { addAuthPage, matchesProduct, newAuthSignals, productHint, suiteQueries, suiteVendor } from "./website";

export const KEYWORDS = /oauth|auth|scope|permission|app[- ]review|review|verification|verify|publish|marketplace|app[- ]store|listing|rate[- ]limit|webhook|api[- ]key|token|security|privacy|install|developer[- ]console|getting[- ]started/i;
export const CANDIDATE_CAP = 25;
export const FETCH_TOP = 10;

export interface Candidate { url: string; title: string; boost?: number }

const score = (c: Candidate) => ((c.url + " " + c.title).match(new RegExp(KEYWORDS.source, "gi"))?.length ?? 0) + (c.boost ?? 0);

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

const WEBSITE_KEYWORDS = new RegExp(`${KEYWORDS.source}|developer|docs|api|reference|integrat`, "i");
const AUTH_QUERIES = ["oauth", "api key", "authentication", "developer"];

/** Discovery when the user gave us the domain: probe well-known docs locations, then targeted site: searches. */
async function discoverFromWebsite(ctx: RunContext, app: AppInfo, add: (c: Candidate) => void, isOfficial: (u: string) => boolean): Promise<void> {
  const root = new URL(app.website!);
  const domain = root.hostname;
  const sig = (app.authSignals ??= newAuthSignals());
  const probe = async (url: string) => {
    try {
      const r = await ctx.deps.safeFetch(url);
      if (r.status >= 400 || !r.contentMd || r.contentMd.length < 40) return null;
      return { url, final: r.url || url, title: r.title ?? "", md: r.contentMd };
    } catch { return null; }
  };
  const pages = [
    `https://${domain}`, `https://docs.${domain}`, `https://developers.${domain}`, `https://${domain}/docs`, `https://${domain}/developers`, `https://${domain}/api`,
  ];
  const lists = [`https://${domain}/llms.txt`, `https://docs.${domain}/llms.txt`, `https://${domain}/sitemap.xml`, `https://docs.${domain}/sitemap.xml`];
  const [pageRes, listRes] = await Promise.all([Promise.all(pages.map(probe)), Promise.all(lists.map(probe))]);

  const docsHit = pageRes.slice(1).find(Boolean) ?? null;
  const docsHostOk = !!pageRes[1];
  for (let i = 0; i < pageRes.length; i++) {
    const p = pageRes[i];
    if (!p) continue;
    addAuthPage(sig, p.url, p.md);
    if (isOfficial(p.final)) add({ url: p.url, title: p.title || app.name, boost: i === 0 ? 1 : 4 });
    for (const c of parseLinks(p.md, p.final)) if (isOfficial(c.url) && WEBSITE_KEYWORDS.test(c.url + " " + c.title)) add(c);
  }
  let fromLists = 0;
  for (const l of listRes) {
    if (!l) continue;
    const isLlms = l.url.endsWith("llms.txt");
    for (const c of parseLinks(l.md, l.final)) {
      if (isOfficial(c.url) && (isLlms ? WEBSITE_KEYWORDS.test(c.url + " " + c.title) : KEYWORDS.test(c.url))) { add({ ...c, boost: isLlms ? 2 : 0 }); fromLists++; }
    }
  }
  if (docsHit && !app.docsRoot) {
    app.docsRoot = docsHit.url;
    await ctx.deps.store.upsertApp({ slug: app.slug, name: app.name, docs_root: app.docsRoot }).catch(() => undefined);
  }
  await ctx.emit("discover", docsHit ? `Found docs at ${hostOf(docsHit.url)}${new URL(docsHit.url).pathname.replace(/\/$/, "")}${fromLists ? `, ${fromLists} index links` : ""}` : `No docs site found; using ${domain} pages`);

  // Suite vendors (Zoho CRM, Teams, Drive...): aim at the product, not the whole vendor.
  const hint = productHint(app.name, app.website);
  const vendor = suiteVendor(app.website);
  if (vendor && hint) {
    const boostFor = (u: string, t: string) => (matchesProduct(`${u} ${t}`, hint, vendor.label) ? 3 : 0);
    if (new URL(app.website!).pathname.length > 1) {
      const pp = await probe(app.website!);
      if (pp) {
        addAuthPage(sig, pp.url, pp.md);
        if (isOfficial(pp.final)) add({ url: pp.url, title: pp.title || app.name, boost: 5 });
        for (const c of parseLinks(pp.md, pp.final)) if (isOfficial(c.url) && WEBSITE_KEYWORDS.test(c.url + " " + c.title)) add({ ...c, boost: boostFor(c.url, c.title) });
      }
    }
    for (const q of suiteQueries(app.website!, hint)) {
      try {
        for (const r of await ctx.deps.braveSearch(q, 5)) if (isOfficial(r.url)) add({ url: r.url, title: r.title, boost: boostFor(r.url, r.title) });
      } catch (e) {
        await ctx.emit("discover", `Search failed for "${q}" (${e instanceof Error ? e.message : "error"})`);
      }
    }
  }

  const hosts = [domain, ...(docsHostOk ? [`docs.${domain}`] : [])];
  for (const h of hosts) {
    for (const kw of AUTH_QUERIES) {
      const q = `site:${h} ${kw}`;
      try {
        for (const r of await ctx.deps.braveSearch(q, 5)) if (isOfficial(r.url)) add({ url: r.url, title: r.title });
      } catch (e) {
        await ctx.emit("discover", `Search failed for "${q}" (${e instanceof Error ? e.message : "error"})`);
      }
    }
  }
}

/** Homepage + /pricing on the app's own official origin. Always fetched (sign-up / sandbox / free-tier scan). */
export function requiredUrls(app: AppInfo): string[] {
  const base = app.website ?? app.docsRoot;
  if (!base) return [];
  try {
    const o = new URL(base).origin;
    if (!o.startsWith("https://")) return [];
    return [`${o}/`, `${o}/pricing`];
  } catch { return []; }
}

/** Targeted fee searches; only official-domain results are kept (code-enforced, verify re-checks the tier). */
export async function discoverFeeUrls(ctx: RunContext, app: AppInfo): Promise<string[]> {
  const out: string[] = [];
  for (const q of [`${app.name} security assessment cost`, `${app.name} API pricing developer`]) {
    try {
      for (const r of await ctx.deps.braveSearch(q, 5)) {
        if (classifyTier(r.url, app) === "official" && !out.includes(r.url)) out.push(r.url);
      }
    } catch (e) {
      await ctx.emit("discover", `Search failed for "${q}" (${e instanceof Error ? e.message : "error"})`);
    }
  }
  const picked = out.slice(0, 3);
  if (picked.length) await ctx.emit("discover", `Found ${picked.length} official fee pages`, { urls: picked });
  return picked;
}

export async function discoverUrls(ctx: RunContext, app: AppInfo): Promise<string[]> {
  const cands = new Map<string, Candidate>();
  const add = (c: Candidate) => { const k = normalizeUrl(c.url); if (!cands.has(k)) cands.set(k, c); };
  const isOfficial = (u: string) => classifyTier(u, app) === "official";

  if (app.userWebsite && app.website) {
    await discoverFromWebsite(ctx, app, add, isOfficial);
    if (cands.size === 0) add({ url: app.website, title: app.name });
    return rankAndPick(ctx, app, cands);
  }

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
  const hint = app.website ? productHint(app.name, app.website) : null;
  if (hint && app.website) queries.push(...suiteQueries(app.website, hint));
  for (const q of queries) {
    try {
      for (const r of await ctx.deps.braveSearch(q, 5)) {
        if (isOfficial(r.url)) add({ url: r.url, title: r.title, boost: hint && matchesProduct(`${r.url} ${r.title}`, hint, suiteVendor(app.website)?.label) ? 3 : 0 });
      }
    } catch (e) {
      await ctx.emit("discover", `Search failed for "${q}" (${e instanceof Error ? e.message : "error"})`);
    }
  }

  // Always keep the docs root / website as a last-resort page
  if (cands.size === 0) {
    for (const u of [app.docsRoot, app.website]) if (u) add({ url: u, title: app.name });
  }
  return rankAndPick(ctx, app, cands);
}

async function rankAndPick(ctx: RunContext, app: AppInfo, cands: Map<string, Candidate>): Promise<string[]> {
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
        user: rankUser(app, all, FETCH_TOP, app.userWebsite ? "authentication (API keys, OAuth), app registration, scopes, review/approval, limits, requirements" : "OAuth app registration, scopes, review/approval, limits, requirements"),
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
