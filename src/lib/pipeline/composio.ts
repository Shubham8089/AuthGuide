// Optional step (after extract, before synthesize): is the app listed in Composio's managed-OAuth directory?
// Composio is a third-party VENDOR of managed auth, not the app's provider. The page is only used as evidence of
// that vendor's own offer; nothing is added unless an exact normalized name/domain match is found and the quote verifies.
import type { RunContext } from "./context";
import type { AppInfo, ExtractedClaim, FetchedSource } from "./types";
import { hostOf, registrableDomain } from "./util";

export const COMPOSIO_URL = "https://docs.composio.dev/toolkits/managed-auth.md";
export const COMPOSIO_HOST = "docs.composio.dev";
export const COMPOSIO_CLAIM_KEY = "alternatives.managed_oauth_composio";

export interface ComposioToolkit { name: string; slug: string; row: string }

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");

/** Rows of the "Composio-managed OAuth available" table only: `| [Name](/toolkits/x.md) | `SLUG` |`. */
export function parseManagedToolkits(md: string): ComposioToolkit[] {
  const out: ComposioToolkit[] = [];
  let inSection = false;
  for (const line of md.split(/\r?\n/)) {
    if (/^##\s/.test(line)) inSection = /composio-managed oauth available/i.test(line);
    if (!inSection) continue;
    const m = line.match(/^\|\s*\[([^\]]+)\]\([^)]*\)\s*\|\s*`([^`]+)`\s*\|\s*$/);
    if (m) out.push({ name: m[1].trim(), slug: m[2].trim(), row: line.trim() });
  }
  return out;
}

/** Exact normalized match on the app name, or on the label of its registrable domain (attio.com -> attio). */
export function matchToolkit(app: Pick<AppInfo, "name" | "website">, list: ComposioToolkit[]): ComposioToolkit | null {
  const keys = new Set<string>();
  if (norm(app.name)) keys.add(norm(app.name));
  const host = app.website ? hostOf(app.website) : null;
  if (host) { const label = norm(registrableDomain(host).split(".")[0]); if (label) keys.add(label); }
  return list.find((t) => keys.has(norm(t.name)) || keys.has(norm(t.slug))) ?? null;
}

export async function composioClaim(ctx: RunContext, app: AppInfo): Promise<ExtractedClaim | null> {
  if (hostOf(COMPOSIO_URL) !== COMPOSIO_HOST) return null;
  let page;
  try {
    ctx.budget.assertOk();
    page = await ctx.deps.safeFetch(COMPOSIO_URL);
  } catch { return null; }
  if (page.status < 200 || page.status >= 300 || page.contentMd.trim().length < 200 || /^\s*<(!doctype|html)/i.test(page.contentMd)) return null;
  const hit = matchToolkit(app, parseManagedToolkits(page.contentMd));
  if (!hit || !ctx.deps.verifyQuote(hit.row, page.contentMd)) return null;
  const source: FetchedSource = {
    url: COMPOSIO_URL, tier: "official", site: COMPOSIO_HOST, publishedAt: page.publishedAt, status: page.status,
    title: "Composio docs: Managed OAuth apps (Composio is a managed-auth vendor, not the app's provider)",
    contentMd: page.contentMd.slice(0, 200 * 1024),
  };
  await ctx.emit("extract", `Composio (third-party managed-auth vendor) lists ${hit.name} as a managed-OAuth toolkit`);
  return {
    source,
    claim: {
      key: COMPOSIO_CLAIM_KEY, section: "alternatives", claimType: "hard_fact", stance: "supports", quote: hit.row,
      statement: `Composio, a third-party managed-auth vendor (not ${app.name}'s provider), lists ${app.name} among toolkits for which Composio provides the OAuth app.`,
    },
  };
}
