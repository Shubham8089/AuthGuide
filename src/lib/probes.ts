// Tested probes: tiny, safe, login-free GETs against OFFICIAL domains. Max 3 requests per app.
// A probe that cannot complete (network, SSRF guard, timeout) yields no claim.
import type { ExtractedClaim, FetchedSource } from "./pipeline/types";

export const PROBE_UA = "AuthGuideProbe/1.0";
export const PROBE_TIMEOUT_MS = 10_000;
export const MAX_PROBES = 3;
const MAX_BODY = 64 * 1024;

export interface ProbeResponse { status: number; headers: Record<string, string>; body: string }
export type ProbeFn = (url: string) => Promise<ProbeResponse>;

export type AuthorizeClass = "rejects unknown client" | "login/consent page" | "not found" | "blocked" | "unclear";

export interface ProbeOptions {
  fetchImpl?: typeof fetch;
  resolver?: (host: string) => Promise<string[]>;
}

/** Real probe: SSRF-guarded, manual redirects (never followed), 10 s timeout, capped body. */
export function makeProbeFn(opts: ProbeOptions = {}): ProbeFn {
  return async (url) => {
    const { assertSafeUrl } = await import("./fetcher");
    const u = await assertSafeUrl(url, opts.resolver);
    const res = await (opts.fetchImpl ?? fetch)(u.toString(), {
      redirect: "manual",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      headers: { "User-Agent": PROBE_UA, Accept: "application/json, text/html;q=0.8, */*;q=0.1" },
    });
    const headers: Record<string, string> = {};
    for (const k of ["content-type", "location", "www-authenticate", "server", "cf-mitigated"]) {
      const v = res.headers.get(k);
      if (v) headers[k] = v;
    }
    let body = "";
    try {
      if (res.body && !(res.status >= 300 && res.status < 400)) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          chunks.push(value);
          if (total >= MAX_BODY) { await reader.cancel(); break; }
        }
        body = Buffer.concat(chunks).toString("utf8").slice(0, MAX_BODY);
      } else await res.body?.cancel();
    } catch { /* body is optional */ }
    return { status: res.status, headers, body };
  };
}

// ---------- classification ----------
const LOGIN_HOST = /(?:^|[./-])(?:login|signin|sign-in|auth|accounts?|sso|id|idp|identity|oauth2?|connect)(?:[./?#-]|$)/i;
export function classifyAuthorize(r: ProbeResponse): AuthorizeClass {
  const loc = r.headers["location"] ?? "";
  const body = r.body.slice(0, 4000);
  const ct = (r.headers["content-type"] ?? "").toLowerCase();
  if (r.status >= 500 || r.status === 429 || r.status === 403 || r.headers["cf-mitigated"] || (/captcha|access denied|attention required/i.test(body.slice(0, 1500)) && r.status >= 400)) return "blocked";
  if (r.status >= 300 && r.status < 400) {
    if (/[?&#]error=/i.test(loc)) return "rejects unknown client";
    try { const u = new URL(loc, "https://x.invalid"); if (LOGIN_HOST.test(u.hostname) || LOGIN_HOST.test(u.pathname)) return "login/consent page"; } catch { /* unclear */ }
    return "unclear";
  }
  if (r.status === 404 || r.status === 410) return "not found";
  if (r.status >= 400 && r.status < 500) return "rejects unknown client";
  if (r.status >= 200 && r.status < 300) {
    if (/invalid[_ ]client|unauthorized[_ ]client|unknown client|client[_ ]id[^.]{0,30}(invalid|not found|unknown)/i.test(body)) return "rejects unknown client";
    return ct.includes("html") || /^\s*<(?:!doctype|html)/i.test(body) ? "login/consent page" : "unclear";
  }
  return "unclear";
}

interface Meta { issuer?: string; authorization_endpoint?: string; token_endpoint?: string; code_challenge_methods_supported?: string[]; scopes_supported?: string[] }
/** Valid metadata: JSON object with issuer and (authorization_endpoint or token_endpoint). */
function parseMeta(body: string): Meta | null {
  try {
    const j = JSON.parse(body) as Meta;
    if (!j || typeof j !== "object" || Array.isArray(j)) return null;
    const str = (v: unknown) => typeof v === "string" && v.trim() !== "";
    return str(j.issuer) && (str(j.authorization_endpoint) || str(j.token_endpoint)) ? j : null;
  } catch { return null; }
}

const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function observation(url: string, r: ProbeResponse): string {
  const parts = [`GET ${url} -> HTTP ${r.status}`];
  const ct = r.headers["content-type"]; if (ct) parts.push(`content-type: ${ct.split(";")[0]}`);
  const loc = r.headers["location"]; if (loc) parts.push(`location: ${trunc(loc, 160)}`);
  const wa = r.headers["www-authenticate"]; if (wa) parts.push(`www-authenticate: ${trunc(wa, 120)}`);
  return parts.join("; ");
}

export interface Observation {
  key: string;
  section: "registration" | "auth_methods";
  statement: string;
  quote: string;
  url: string;
  status: number;
  observedAt: string;
  kind: "metadata" | "authorize";
}

const isoDay = (iso: string) => iso.slice(0, 10);

/** Find an authorize URL in claim `registration.authorize_url` (official source, URL present in statement or quote). */
export function authorizeUrlFromClaims(claims: ExtractedClaim[], isOfficialUrl: (u: string) => boolean): string | null {
  for (const { claim, source } of claims) {
    if (!/^registration\.(authorize_url|authorization_endpoint)$/.test(claim.key.toLowerCase())) continue;
    if (source.tier !== "official") continue;
    const text = `${claim.quote ?? ""} ${claim.statement}`;
    for (const m of text.matchAll(/https:\/\/[^\s"'<>)\]`]+/g)) {
      const raw = m[0].replace(/[.,;:]+$/, "");
      if (/[{}$<>]/.test(raw)) continue;
      try {
        const u = new URL(raw);
        if (isOfficialUrl(u.toString())) { u.search = ""; u.hash = ""; return u.toString(); }
      } catch { /* next */ }
    }
  }
  return null;
}

export interface RunProbesInput {
  probe: ProbeFn;
  /** Origin used for /.well-known (official docs/website origin); null skips them. */
  origin: string | null;
  claims: ExtractedClaim[];
  isOfficialUrl: (url: string) => boolean;
  now: () => Date;
}

/** At most MAX_PROBES requests. Failures produce no observation. */
export async function runProbes(i: RunProbesInput): Promise<Observation[]> {
  const out: Observation[] = [];
  let used = 0;
  const attempt = async (url: string): Promise<ProbeResponse | null> => {
    if (used >= MAX_PROBES || !i.isOfficialUrl(url)) return null;
    used++;
    try { return await i.probe(url); } catch { return null; }
  };
  const stamp = () => i.now().toISOString();

  let meta: Meta | null = null;
  if (i.origin) {
    const targets: [string, string, string][] = [
      ["tested.oauth_metadata", `${i.origin}/.well-known/oauth-authorization-server`, "OAuth metadata"],
      ["tested.openid_config", `${i.origin}/.well-known/openid-configuration`, "OpenID configuration"],
    ];
    for (const [key, url, label] of targets) {
      if (meta) break; // metadata found: skip the second well-known request
      const r = await attempt(url);
      if (!r) continue;
      const at = stamp();
      const m = r.status === 200 ? parseMeta(r.body) : null;
      if (!m) continue; // no valid metadata: no claim
      let quote = observation(url, r);
      {
        meta = m;
        const extra = [m.issuer && `issuer=${m.issuer}`, m.authorization_endpoint && `authorization_endpoint=${m.authorization_endpoint}`, m.code_challenge_methods_supported?.length && `code_challenge_methods_supported=${m.code_challenge_methods_supported.join(",")}`].filter(Boolean);
        if (extra.length) quote += `; ${trunc(extra.join("; "), 300)}`;
      }
      out.push({
        key, section: "registration", url, status: r.status, observedAt: at, kind: "metadata", quote,
        statement: `Tested ${isoDay(at)}: ${label} found (HTTP ${r.status}).`,
      });
    }
  }

  let authUrl = authorizeUrlFromClaims(i.claims, i.isOfficialUrl);
  if (!authUrl && meta?.authorization_endpoint) {
    try { const u = new URL(meta.authorization_endpoint); if (u.protocol === "https:" && i.isOfficialUrl(u.toString())) { u.search = ""; authUrl = u.toString(); } } catch { /* ignore */ }
  }
  if (authUrl) {
    const u = new URL(authUrl);
    u.searchParams.set("client_id", "authguide-probe");
    u.searchParams.set("redirect_uri", "https://example.com/cb");
    u.searchParams.set("response_type", "code");
    const r = await attempt(u.toString());
    if (r) {
      const at = stamp();
      const cls = classifyAuthorize(r);
      if (cls === "unclear") return out; // ambiguous response: no claim
      out.push({
        key: "tested.authorize_endpoint", section: "registration", url: u.toString(), status: r.status, observedAt: at, kind: "authorize",
        quote: `${observation(u.toString(), r)}; classified: ${cls}`,
        statement: `Tested ${isoDay(at)}: authorize endpoint ${cls} (HTTP ${r.status}).`,
      });
    }
  }
  return out;
}

/** Observations -> synthetic first-party sources + candidate claims (quote is a verbatim span of the source text). */
export function observationsToExtracted(obs: Observation[]): { claims: ExtractedClaim[]; sources: FetchedSource[] } {
  const claims: ExtractedClaim[] = [];
  const sources: FetchedSource[] = [];
  for (const o of obs) {
    const source: FetchedSource = {
      url: o.url, title: "AuthGuide probe", tier: "official", site: new URL(o.url).hostname, publishedAt: o.observedAt,
      contentMd: o.quote, status: o.status,
    };
    sources.push(source);
    claims.push({
      claim: { key: o.key, section: o.section, statement: o.statement, claimType: "hard_fact", quote: o.quote.slice(0, 600), stance: "supports" },
      source, tested: true,
    });
  }
  return { claims, sources };
}
