// Pure helpers for the "user supplies the website" flow: domain normalization,
// candidate-site filtering for /api/resolve, and auth-method detection.
import { registrableDomain, hostOf } from "./util";

const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:xn--[a-z0-9-]{1,59}|[a-z]{2,63})$/;

/** "pactbase.in", "www.pactbase.in/docs", "https://pactbase.in" -> "https://pactbase.in". null when not a plain domain. */
export function normalizeWebsite(input: string): string | null {
  const raw = (input ?? "").trim();
  if (!raw || raw.length > 300 || /\s/.test(raw)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  if (hasScheme && !/^https?:\/\//i.test(raw)) return null;
  if (!hasScheme && /^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^/]+:\d+(\/|$)/.test(raw)) return null; // mailto:, javascript:
  let u: URL;
  try { u = new URL(hasScheme ? raw : `https://${raw}`); } catch { return null; }
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  if (!HOST_RE.test(host)) return null;
  return `https://${host}`;
}

// ---- candidate filtering (/api/resolve) ----
export const BLOCKED_CANDIDATE_DOMAINS = new Set([
  "linkedin.com", "wikipedia.org", "wikimedia.org", "wikidata.org", "reddit.com", "youtube.com", "youtu.be", "crunchbase.com",
  "github.com", "gitlab.com", "facebook.com", "instagram.com", "twitter.com", "x.com", "tiktok.com", "pinterest.com", "quora.com",
  "medium.com", "substack.com", "producthunt.com", "g2.com", "capterra.com", "trustpilot.com", "glassdoor.com", "indeed.com",
  "techcrunch.com", "forbes.com", "bloomberg.com", "reuters.com", "cnbc.com", "businesswire.com", "prnewswire.com", "zoominfo.com",
  "stackoverflow.com", "news.ycombinator.com", "apps.apple.com", "play.google.com", "amazon.com", "yelp.com",
]);

export interface SiteCandidate { domain: string; url: string; title: string; description: string }
export interface RawResult { title: string; url: string; description: string }

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const stripTags = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x?27;|&#39;/g, "'").replace(/\s+/g, " ").trim();

/** Up to `max` distinct official-looking sites. Skips social/wiki/news domains unless the query is about them. */
export function filterCandidates(results: RawResult[], query: string, max = 4): SiteCandidate[] {
  const q = query.toLowerCase();
  const out: SiteCandidate[] = [];
  const seen = new Set<string>();
  for (const r of results) {
    const host = hostOf(r.url);
    if (!host) continue;
    let protocol = "";
    try { protocol = new URL(r.url).protocol; } catch { continue; }
    if (protocol !== "https:" && protocol !== "http:") continue;
    const domain = registrableDomain(host);
    if (seen.has(domain)) continue;
    if (BLOCKED_CANDIDATE_DOMAINS.has(domain) && !q.includes(domain.split(".")[0])) continue;
    if (!HOST_RE.test(domain)) continue;
    seen.add(domain);
    out.push({ domain, url: `https://${domain}`, title: clip(stripTags(r.title || domain), 90), description: clip(stripTags(r.description || ""), 160) });
    if (out.length >= max) break;
  }
  return out;
}

// ---- candidate scoring (/api/resolve) ----
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** +3 when the domain label (no TLD) contains the normalized query (or equals one of its words); +1 when title/description has the query as a whole word. */
export function scoreCandidate(c: SiteCandidate, query: string): number {
  const nq = norm(query);
  if (!nq) return 0;
  let score = 0;
  const label = norm(c.domain.split(".")[0]);
  const qWords = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  // label contains the query, or the query (several words) contains the label as a whole word; "pact" does not match "pactbase"
  if (label.length >= 3 && nq.length >= 3 && (label.includes(nq) || qWords.includes(label))) score += 3;
  const words = query.trim().split(/\s+/).map(escRe).join("\\s+");
  if (words && new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, "iu").test(`${c.title} ${c.description}`)) score += 1;
  return score;
}

/**
 * Merge results from several queries, score, and pick at most `max` chips.
 * Zero-score candidates are dropped unless fewer than 2 scored remain; when nothing scores, returns [] (UI shows only the website input).
 */
export function rankCandidates(results: RawResult[], query: string, max = 4): SiteCandidate[] {
  const all = filterCandidates(results, query, 50).map((c, i) => ({ c, i, s: scoreCandidate(c, query) }));
  all.sort((a, b) => b.s - a.s || a.i - b.i);
  const scored = all.filter((x) => x.s > 0);
  if (!scored.length) return [];
  const pick = scored.length >= 2 ? scored : [...scored, ...all.filter((x) => x.s === 0).slice(0, 2 - scored.length)];
  return pick.slice(0, max).map((x) => x.c);
}

// ---- auth-method detection ----
export interface AuthSignals { oauthPages: number; apiKeyPages: number; noOauth: boolean; seen: Set<string> }
export type AuthHint = "api_key_only" | "oauth_only" | "both" | "unknown";

export const newAuthSignals = (): AuthSignals => ({ oauthPages: 0, apiKeyPages: 0, noOauth: false, seen: new Set() });

const OAUTH_RE = /\boauth\s?2?(?:\.0)?\b|authorization[_ ]code|\bclient[_ ]secret\b|\bopenid connect\b/i;
const APIKEY_RE = /\bapi[- _]?keys?\b|\bapi[- ]token\b|\bbearer token\b|\bpersonal access token\b|\bx-api-key\b|\bsecret key\b/i;
const NO_OAUTH_RE = /\b(?:no|not|without|doesn'?t|does not|don'?t|do not|isn'?t|aren'?t)\b[^.\n]{0,40}\boauth\b/i;

/** Count one page (deduped by URL) toward the auth signals. */
export function addAuthPage(s: AuthSignals, url: string, text: string): void {
  if (s.seen.has(url)) return;
  s.seen.add(url);
  const t = text.slice(0, 60_000);
  if (OAUTH_RE.test(t)) s.oauthPages++;
  if (APIKEY_RE.test(t)) s.apiKeyPages++;
  if (NO_OAUTH_RE.test(t)) s.noOauth = true;
}

export function authHintOf(s: AuthSignals): AuthHint {
  const oauth = s.oauthPages >= 2 && !(s.noOauth && s.oauthPages <= 3);
  const key = s.apiKeyPages >= 1;
  if (oauth && key) return "both";
  if (key) return "api_key_only";
  if (oauth) return "oauth_only";
  return "unknown";
}

export const AUTH_HINT_LABEL: Record<AuthHint, string> = {
  api_key_only: "API key only", oauth_only: "OAuth only", both: "API key and OAuth", unknown: "not determined",
};
