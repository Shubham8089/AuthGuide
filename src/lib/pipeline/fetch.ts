// Step 3: fetch pages (concurrency 4) via lib/fetcher (SSRF-safe), classify tier, persist to `sources`.
import type { RunContext } from "./context";
import type { AppInfo, FetchedSource, SourceRow } from "./types";
import { classifyTier, hostOf, pool, sha256, shortUrl } from "./util";

export const MAX_CONTENT = 200 * 1024;
const hasExtension = (url: string) => /\.[a-z0-9]{1,5}$/i.test(new URL(url).pathname);

export interface FetchOutcome { sources: FetchedSource[]; failed: string[] }

async function fetchOne(ctx: RunContext, url: string) {
  // Mintlify/Docusaurus-style markdown variant first: cleaner text, better quote matching.
  try {
    if (!hasExtension(url)) {
      const md = await ctx.deps.safeFetch(url.replace(/\/$/, "") + ".md").catch(() => null);
      if (md && md.status >= 200 && md.status < 300 && md.contentMd.trim().length > 200 && !/^\s*<(!doctype|html)/i.test(md.contentMd)) return md;
    }
  } catch { /* fall through */ }
  return ctx.deps.safeFetch(url);
}

export async function fetchPages(ctx: RunContext, app: AppInfo, urls: string[], opts: { announce?: boolean } = {}): Promise<FetchOutcome> {
  const failed: string[] = [];
  const results = await pool(urls, 4, async (url): Promise<FetchedSource | null> => {
    try {
      ctx.budget.assertOk();
      const r = await fetchOne(ctx, url);
      if (r.status < 200 || r.status >= 300 || !r.contentMd.trim()) throw new Error(`HTTP ${r.status}`);
      const content = r.contentMd.slice(0, MAX_CONTENT);
      const src: FetchedSource = {
        url, title: r.title, tier: classifyTier(url, app), site: hostOf(url) ?? "", publishedAt: r.publishedAt,
        contentMd: content, status: r.status,
      };
      if (opts.announce !== false) await ctx.emit("fetch", `Read ${shortUrl(url)} (${(content.length / 1024).toFixed(1)} KB)`);
      return src;
    } catch (e) {
      failed.push(url);
      if (opts.announce !== false) await ctx.emit("fetch", `Skipped ${shortUrl(url)} (${e instanceof Error ? e.message : "error"})`);
      return null;
    }
  });
  return { sources: results.filter((s): s is FetchedSource => !!s), failed };
}

export async function persistSources(ctx: RunContext, app: AppInfo, sources: FetchedSource[]) {
  if (!sources.length) return;
  const rows: SourceRow[] = sources.map((s) => ({
    url: s.url, title: s.title, tier: s.tier, site: s.site, published_at: s.publishedAt,
    content_md: s.contentMd, content_hash: sha256(s.contentMd), http_status: s.status,
  }));
  await ctx.deps.store.insertSources(app.id, rows);
}
