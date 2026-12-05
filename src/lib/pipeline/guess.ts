// "Domain guess": for a bare product name (single token), probe likely domains in parallel with web search
// so poorly indexed sites (e.g. pactbase.in) still produce a candidate chip.
import { safeFetch, type Resolver } from "@/lib/fetcher";
import { registrableDomain, hostOf } from "./util";
import { candidateKey, filterCandidates, rankCandidates, type RawResult, type SiteCandidate } from "./website";

export const GUESS_TLDS = ["com", "io", "in", "ai", "app", "dev", "co"] as const;
export const GUESS_TIMEOUT_MS = 3_000;
export const GUESS_TOTAL_MS = 5_000;
export const MAX_GUESSED = 2;
export const MAX_CHIPS = 4;

const TOKEN_RE = /^[a-z0-9-]{3,30}$/i;
const PARKED_RE = /domain for sale|this domain|buy this domain|parked|domain is for sale|is for sale/i;

/** The lowercased token when the query is a single bare name, else null. */
export function guessToken(query: string): string | null {
  const t = (query ?? "").trim().toLowerCase();
  return TOKEN_RE.test(t) ? t : null;
}

export interface GuessDeps {
  fetchImpl?: typeof fetch;
  resolver?: Resolver;
  timeoutMs?: number;
  totalMs?: number;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x?27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

function metaDescription(html: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/\b(?:name|property)\s*=\s*["'](?:description|og:description)["']/i.test(tag)) continue;
    const m = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const v = decode(m?.[1] ?? m?.[2] ?? "");
    if (v) return v;
  }
  return "";
}

async function probe(domain: string, deps: GuessDeps): Promise<SiteCandidate | null> {
  const doFetch = deps.fetchImpl ?? fetch;
  let last: Response | null = null;
  const capture: typeof fetch = async (input, init) => {
    const res = await doFetch(input, init);
    last = res.status >= 200 && res.status < 300 ? res.clone() : null; // cloning a body we cancel would hang
    return res;
  };
  try {
    const page = await safeFetch(`https://${domain}/`, {
      fetchImpl: capture, resolver: deps.resolver, timeoutMs: deps.timeoutMs ?? GUESS_TIMEOUT_MS, maxBytes: 512 * 1024, maxRedirects: 2,
    });
    const res = last as Response | null;
    if (!res || page.status < 200 || page.status >= 300) return null;
    if (!(res.headers.get("content-type") || "").toLowerCase().includes("html")) return null;
    const finalHost = hostOf(page.url);
    if (!finalHost || registrableDomain(finalHost) !== domain) return null;
    const html = (await res.text()).slice(0, 200_000);
    const rawTitle = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/<[^>]+>/g, ""));
    const title = rawTitle || page.title || "";
    if (PARKED_RE.test(`${title} ${page.contentMd.slice(0, 2000)}`)) return null;
    return { domain, url: `https://${domain}`, title: clip(title || domain, 90), description: clip(metaDescription(html), 160) };
  } catch {
    return null;
  }
}

/** Probe `<token>.<tld>` for each TLD; resolved sites in GUESS_TLDS order. Never throws. */
export async function guessDomains(token: string, deps: GuessDeps = {}): Promise<SiteCandidate[]> {
  const all = Promise.all(GUESS_TLDS.map((tld) => probe(`${token}.${tld}`, deps)));
  const cap = new Promise<(SiteCandidate | null)[]>((r) => setTimeout(() => r([]), deps.totalMs ?? GUESS_TOTAL_MS));
  try {
    const res: (SiteCandidate | null)[] = await Promise.race([all, cap]);
    return res.filter((c): c is SiteCandidate => !!c);
  } catch {
    return [];
  }
}

/**
 * Guessed sites go first (max 2: the one also seen in Brave results, then TLD order), then ranked Brave
 * candidates, deduped by registrable domain, at most MAX_CHIPS.
 */
export function mergeGuessed(raw: RawResult[], guessed: SiteCandidate[], query: string, token: string | null): SiteCandidate[] {
  const brave = rankCandidates(raw, query, MAX_CHIPS);
  if (!token) return brave;
  const seenInBrave = new Set(filterCandidates(raw, query, 50).map((c) => c.domain));
  const tldRank = (d: string) => GUESS_TLDS.indexOf(d.split(".").slice(1).join(".") as (typeof GUESS_TLDS)[number]);
  const picked = guessed
    .filter((g) => g.domain.split(".")[0] === token)
    .sort((a, b) => Number(seenInBrave.has(b.domain)) - Number(seenInBrave.has(a.domain)) || tldRank(a.domain) - tldRank(b.domain))
    .slice(0, MAX_GUESSED);
  const out: SiteCandidate[] = [];
  const seen = new Set<string>();
  for (const c of [...picked, ...brave]) {
    const d = candidateKey({ domain: registrableDomain(c.domain), path: c.path });
    if (seen.has(d)) continue;
    seen.add(d);
    out.push(c);
    if (out.length >= MAX_CHIPS) break;
  }
  return out;
}

/** Brave (via `search`) and domain guessing run in parallel; either side may fail silently. */
export async function findCandidates(
  q: string,
  search: (query: string, n: number) => Promise<RawResult[]>,
  deps: GuessDeps = {},
): Promise<SiteCandidate[]> {
  const token = guessToken(q);
  const [settled, guessed] = await Promise.all([
    Promise.allSettled([search(`${q} official website`, 10), search(`${q} API docs developers`, 10)]),
    token ? guessDomains(token, deps) : Promise.resolve([] as SiteCandidate[]),
  ]);
  const ok = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!ok.length && !guessed.length) throw (settled[0] as PromiseRejectedResult).reason;
  return mergeGuessed(ok.flat(), guessed, q, token);
}
