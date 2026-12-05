// Pure helpers for the "user supplies the website" flow: domain normalization,
// candidate-site filtering for /api/resolve, and auth-method detection.
import { registrableDomain, hostOf } from "./util";

const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:xn--[a-z0-9-]{1,59}|[a-z]{2,63})$/;

// ---- suite vendors (one domain, many products: Zoho CRM/HRMS, Teams/Outlook, Drive/Maps) ----
export const SUITE_VENDORS: Record<string, { label: string; docs: string[] }> = {
  "microsoft.com": { label: "Microsoft", docs: ["learn.microsoft.com", "microsoft.com"] },
  "google.com": { label: "Google", docs: ["developers.google.com", "cloud.google.com", "workspace.google.com"] },
  "zoho.com": { label: "Zoho", docs: ["zoho.com"] },
  "atlassian.com": { label: "Atlassian", docs: ["developer.atlassian.com", "support.atlassian.com"] },
  "salesforce.com": { label: "Salesforce", docs: ["developer.salesforce.com", "help.salesforce.com"] },
  "adobe.com": { label: "Adobe", docs: ["developer.adobe.com", "helpx.adobe.com"] },
  "amazon.com": { label: "Amazon", docs: ["aws.amazon.com", "docs.aws.amazon.com"] },
  "oracle.com": { label: "Oracle", docs: ["docs.oracle.com", "developer.oracle.com"] },
  "sap.com": { label: "SAP", docs: ["api.sap.com", "help.sap.com"] },
  "ibm.com": { label: "IBM", docs: ["developer.ibm.com", "www.ibm.com/docs"] },
};

/** The suite vendor entry for a host or URL, or null. */
export function suiteVendor(hostOrUrl: string | null | undefined): { domain: string; label: string; docs: string[] } | null {
  if (!hostOrUrl) return null;
  const host = /^https?:\/\//i.test(hostOrUrl) ? hostOf(hostOrUrl) : hostOrUrl.toLowerCase().replace(/^www\./, "");
  if (!host) return null;
  const domain = registrableDomain(host);
  const v = SUITE_VENDORS[domain];
  return v ? { domain, ...v } : null;
}

const LANGS = new Set(["en", "de", "fr", "es", "it", "pt", "ja", "ko", "zh", "nl", "sv", "ru", "tr", "pl", "id", "ar", "hi"]);
const isLocaleSeg = (s: string) => /^[a-z]{2}[-_][a-z]{2,4}$/i.test(s) || LANGS.has(s.toLowerCase());
const SEG_RE = /^[A-Za-z0-9._~-]{1,60}$/;

/** Safe product path ("/crm", "/en-us/microsoft-teams") or "" when absent or unsafe. At most 4 plain segments, no query or hash. */
export function cleanProductPath(pathname: string): string {
  const segs = pathname.split("/").filter(Boolean);
  if (!segs.length || segs.length > 4) return "";
  for (const s of segs) if (!SEG_RE.test(s) || /^\.+$/.test(s)) return "";
  return "/" + segs.join("/");
}

/** First non-locale path segment of a URL ("/en-us/microsoft-teams/x" -> "/microsoft-teams"), or "". */
export function productPathOf(url: string): string {
  let p: string;
  try { p = new URL(url).pathname; } catch { return ""; }
  const seg = p.split("/").filter(Boolean).find((s) => !isLocaleSeg(s));
  return seg && SEG_RE.test(seg) && !/^\.+$/.test(seg) ? `/${seg.toLowerCase()}` : "";
}

const ACRONYMS = new Set(["crm", "hrms", "erp", "hr", "ai", "bi", "api", "sdk", "cpq", "hcm", "scm", "sso", "aws", "ibm", "sap"]);

/** "microsoft-teams" -> "Microsoft Teams", "crm" (zoho.com) -> "Zoho CRM". */
export function productNameFromPath(path: string, vendorLabel: string): string | null {
  const seg = path.split("/").filter(Boolean).find((s) => !isLocaleSeg(s));
  if (!seg) return null;
  const words = seg.split(/[-_.]+/).filter(Boolean).map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
  if (!words.length) return null;
  const joined = words.join(" ");
  return joined.toLowerCase().includes(vendorLabel.toLowerCase()) ? joined : `${vendorLabel} ${joined}`;
}

/**
 * Product name hint for suite vendors: the user's query when it is a name ("Teams", "Zoho CRM"), else derived from the
 * website path. Null when the site is not a known suite vendor or nothing identifies a product.
 */
export function productHint(query: string, website: string | null | undefined): string | null {
  const v = suiteVendor(website);
  if (!v) return null;
  const q = (query ?? "").trim();
  if (q && q.length <= 60 && !/^https?:\/\//i.test(q) && !/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q)) return q;
  let path = "";
  try { path = new URL(website!).pathname; } catch { /* none */ }
  return productNameFromPath(path, v.label);
}

const normText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
/** True when any distinctive word of the hint (not the vendor name) appears in the text. */
export function matchesProduct(text: string, hint: string | null, vendorLabel = ""): boolean {
  if (!hint) return false;
  const vl = vendorLabel.toLowerCase();
  const words = hint.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && w !== vl);
  const t = normText(text);
  return words.some((w) => t.includes(w));
}

/** Extra Brave queries that aim at one product of a suite vendor (empty for other sites). */
export function suiteQueries(website: string, hint: string | null): string[] {
  const v = suiteVendor(website);
  if (!v || !hint) return [];
  const q = `"${hint}"`;
  const out: string[] = [];
  for (const dh of v.docs.slice(0, 2)) out.push(`site:${dh} ${q} oauth authentication`);
  const path = productPathOf(website);
  const host = hostOf(website) ?? v.domain;
  if (path) {
    out.push(`site:${host}${path} oauth authentication`);
    if (v.domain === "zoho.com") out.push(`site:zoho.com${path}/developer oauth`);
  }
  out.push(`${q} ${v.label} developer API oauth scopes`);
  return [...new Set(out)].slice(0, 5);
}

/** "pactbase.in", "www.pactbase.in/docs", "https://pactbase.in" -> "https://pactbase.in". null when not a plain domain.
 *  For known suite vendors a safe product path is kept ("zoho.com/crm/" -> "https://zoho.com/crm"). */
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
  if (suiteVendor(host)) {
    const path = cleanProductPath(u.pathname);
    if (path) return `https://${host}${path}`;
  }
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

export interface SiteCandidate {
  domain: string; url: string; title: string; description: string;
  /** Suite vendors only: product path ("/microsoft-teams") and the chip label ("Microsoft Teams · microsoft.com/microsoft-teams"). */
  path?: string; label?: string;
}
/** Identity of a candidate: product-bearing suite candidates are distinct per path, others per registrable domain. */
export const candidateKey = (c: Pick<SiteCandidate, "domain" | "path">) => c.domain + (c.path ?? "");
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
    const vendor = suiteVendor(domain);
    const path = vendor ? productPathOf(r.url) : "";
    const key = domain + path;
    if (seen.has(key)) continue;
    if (BLOCKED_CANDIDATE_DOMAINS.has(domain) && !q.includes(domain.split(".")[0])) continue;
    if (!HOST_RE.test(domain)) continue;
    seen.add(key);
    const base = { domain, title: clip(stripTags(r.title || domain), 90), description: clip(stripTags(r.description || ""), 160) };
    if (vendor && path) {
      const shownHost = host === domain ? domain : host;
      const product = productNameFromPath(path, vendor.label);
      out.push({ ...base, url: `https://${shownHost}${path}`, path, label: `${product ?? path.slice(1)} · ${shownHost}${path}` });
    } else {
      out.push({ ...base, url: `https://${domain}` });
    }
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
  const vendor = suiteVendor(c.domain);
  if (vendor && c.path && matchesProduct(`${c.path} ${c.title}`, query, vendor.label)) score += 3;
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
