// SSRF-safe fetcher: HTTPS only, DNS-resolved IP checks on every hop, size/time caps, HTML -> Markdown.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { JSDOM, VirtualConsole } from "jsdom";
import { Readability } from "@mozilla/readability";
import TurndownService from "turndown";

export const FETCH_LIMITS = {
  timeoutMs: 15_000,
  maxBytes: 2 * 1024 * 1024,
  maxRedirects: 3,
  maxContentChars: 200 * 1024,
} as const;

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

// ---------- IP classification ----------

function parseIPv4(ip: string): number[] | null {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const o = m.slice(1).map(Number);
  return o.every((n) => n >= 0 && n <= 255) ? o : null;
}

function isBlockedIPv4(o: number[]): boolean {
  const [a, b, c] = o;
  return (
    a === 0 || // "this" network
    a === 10 ||
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local + cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
    (a === 192 && b === 0 && c === 2) || // TEST-NET-1
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multicast, reserved, broadcast
  );
}

/** Parse an IPv6 literal to 8 16-bit groups, or null if invalid. */
function parseIPv6(ip: string): number[] | null {
  let s = ip.toLowerCase();
  const zone = s.indexOf("%");
  if (zone !== -1) s = s.slice(0, zone);
  // embedded IPv4 tail
  const lastColon = s.lastIndexOf(":");
  const tail = s.slice(lastColon + 1);
  if (tail.includes(".")) {
    const v4 = parseIPv4(tail);
    if (!v4) return null;
    s = s.slice(0, lastColon + 1) + ((v4[0] << 8) | v4[1]).toString(16) + ":" + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  let groups: string[];
  if (halves.length === 2) {
    const missing = 8 - head.length - rest.length;
    if (missing < 1) return null;
    groups = [...head, ...Array(missing).fill("0"), ...rest];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;
  const out = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return out.some(Number.isNaN) ? null : out;
}

function isBlockedIPv6(g: number[]): boolean {
  const allZeroUpTo = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (g.every((x) => x === 0)) return true; // ::
  if (allZeroUpTo(7) && g[7] === 1) return true; // ::1
  const embedded = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255];
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  if (allZeroUpTo(5) && (g[5] === 0xffff || g[5] === 0)) return isBlockedIPv4(embedded(g[6], g[7]));
  // NAT64 64:ff9b::/96
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isBlockedIPv4(embedded(g[6], g[7]));
  // 6to4 2002::/16 embeds an IPv4 address
  if (g[0] === 0x2002) return isBlockedIPv4(embedded(g[1], g[2]));
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
  return false;
}

/** True if the literal IP is private, loopback, link-local, metadata, multicast, reserved, or unparseable. */
export function isBlockedIp(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, "");
  const v = isIP(bare);
  if (v === 4) {
    const o = parseIPv4(bare);
    return !o || isBlockedIPv4(o);
  }
  if (v === 6) {
    const g = parseIPv6(bare);
    return !g || isBlockedIPv6(g);
  }
  return true; // not an IP: treat as blocked
}

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".localdomain", ".lan", ".home.arpa", ".intranet"];
const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal", "metadata", "instance-data"]);

export type Resolver = (hostname: string) => Promise<string[]>;

export const defaultResolver: Resolver = async (hostname) => {
  const res = await lookup(hostname, { all: true, verbatim: true });
  return res.map((r) => r.address);
};

/** Throws SsrfError unless `rawUrl` is a public https URL. Returns the parsed URL. */
export async function assertSafeUrl(rawUrl: string, resolver: Resolver = defaultResolver): Promise<URL> {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new SsrfError(`Invalid URL`);
  }
  if (u.protocol !== "https:") throw new SsrfError(`Blocked scheme "${u.protocol}" (https only)`);
  if (u.username || u.password) throw new SsrfError("Credentials in URL are not allowed");
  if (u.port && u.port !== "443") throw new SsrfError(`Blocked port ${u.port}`);

  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) throw new SsrfError("Missing host");
  if (BLOCKED_HOSTS.has(host) || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new SsrfError(`Blocked host "${host}"`);
  }
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new SsrfError(`Blocked IP address ${host}`);
    return u;
  }
  let addrs: string[];
  try {
    addrs = await resolver(host);
  } catch {
    throw new SsrfError(`Could not resolve host "${host}"`);
  }
  if (addrs.length === 0) throw new SsrfError(`No addresses for host "${host}"`);
  for (const a of addrs) {
    if (isBlockedIp(a)) throw new SsrfError(`Host "${host}" resolves to a blocked address`);
  }
  return u;
}

// ---------- HTML -> Markdown ----------

const turndown = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });
turndown.remove(["script", "style", "noscript", "iframe"]);

function parseDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = Date.parse(s.trim());
  if (Number.isNaN(t)) return null;
  const y = new Date(t).getUTCFullYear();
  if (y < 1995 || t > Date.now() + 86_400_000) return null;
  return new Date(t).toISOString();
}

/** Look for a published (else modified) date in meta tags, JSON-LD, or <time>. */
export function extractPublishedDate(doc: Document): string | null {
  const metaNames = [
    "article:published_time", "og:article:published_time", "datePublished", "date", "dc.date", "dc.date.issued",
    "publish-date", "pubdate", "parsely-pub-date", "sailthru.date",
  ];
  const metaMod = ["article:modified_time", "og:updated_time", "dateModified", "last-modified", "revised"];
  const meta = (names: string[]) => {
    for (const n of names) {
      const el = Array.from(doc.querySelectorAll("meta")).find(
        (m) => (m.getAttribute("property") || m.getAttribute("name") || m.getAttribute("itemprop") || "").toLowerCase() === n.toLowerCase(),
      );
      const d = parseDate(el?.getAttribute("content"));
      if (d) return d;
    }
    return null;
  };
  const ld = (key: string) => {
    for (const s of Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))) {
      try {
        const stack: unknown[] = [JSON.parse(s.textContent || "null")];
        while (stack.length) {
          const cur = stack.pop();
          if (Array.isArray(cur)) stack.push(...cur);
          else if (cur && typeof cur === "object") {
            const rec = cur as Record<string, unknown>;
            if (typeof rec[key] === "string") {
              const d = parseDate(rec[key] as string);
              if (d) return d;
            }
            stack.push(...Object.values(rec).filter((v) => v && typeof v === "object"));
          }
        }
      } catch {
        /* ignore malformed JSON-LD */
      }
    }
    return null;
  };
  const time = () => {
    const el = doc.querySelector("time[datetime]");
    return parseDate(el?.getAttribute("datetime"));
  };
  return meta(metaNames) || ld("datePublished") || time() || meta(metaMod) || ld("dateModified");
}

/** Dates in markdown frontmatter or a leading "Last updated" line. */
export function extractMarkdownDate(md: string): string | null {
  const head = md.slice(0, 2000);
  const fm = head.match(/^---\s*\n([\s\S]*?)\n---/);
  const scope = fm ? fm[1] : head;
  const m = scope.match(/^\s*(?:date|published|publishdate|last[_ -]?updated|updated|lastmod|modified)\s*:\s*["']?([^\n"']+)/im);
  return parseDate(m?.[1]) ?? null;
}

export function htmlToMarkdown(html: string, pageUrl: string): { md: string; title: string | null; publishedAt: string | null } {
  const vc = new VirtualConsole(); // swallow CSS/script parse noise
  const dom = new JSDOM(html, { url: pageUrl, virtualConsole: vc });
  const doc = dom.window.document;
  const publishedAt = extractPublishedDate(doc);
  const docTitle = doc.querySelector("title")?.textContent?.trim() || doc.querySelector("h1")?.textContent?.trim() || null;
  let md = "";
  let title = docTitle;
  try {
    const article = new Readability(doc.cloneNode(true) as Document).parse();
    if (article?.content && (article.textContent?.trim().length ?? 0) > 200) {
      md = turndown.turndown(article.content);
      title = article.title?.trim() || title;
    }
  } catch {
    /* fall back below */
  }
  if (!md) {
    // Readability can discard docs/reference pages; fall back to <main> / <body>.
    const root = doc.querySelector("main, article, [role=main]") ?? doc.body;
    md = root ? turndown.turndown(root.innerHTML) : "";
  }
  dom.window.close();
  return { md: md.replace(/\n{3,}/g, "\n\n").trim(), title, publishedAt };
}

// ---------- llms.txt helper ----------

/** Parse markdown links out of llms.txt: returns absolute URLs with titles. */
export function parseLlmsTxt(text: string, base: string): { title: string; url: string }[] {
  const out: { title: string; url: string }[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    try {
      out.push({ title: m[1].trim(), url: new URL(m[2], base).toString() });
    } catch {
      /* skip */
    }
  }
  return out;
}

// ---------- safeFetch ----------

export interface FetchedPage {
  url: string;
  status: number;
  contentMd: string;
  title: string | null;
  publishedAt: string | null;
}

export interface SafeFetchOptions {
  fetchImpl?: typeof fetch;
  resolver?: Resolver;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel();
    throw new Error(`Response too large (${declared} bytes)`);
  }
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`Response exceeded ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function safeFetch(url: string, opts: SafeFetchOptions = {}): Promise<FetchedPage> {
  const doFetch = opts.fetchImpl ?? fetch;
  const resolver = opts.resolver ?? defaultResolver;
  const maxRedirects = opts.maxRedirects ?? FETCH_LIMITS.maxRedirects;
  const maxBytes = opts.maxBytes ?? FETCH_LIMITS.maxBytes;
  const signal = AbortSignal.timeout(opts.timeoutMs ?? FETCH_LIMITS.timeoutMs);

  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const u = await assertSafeUrl(current, resolver);
    const res = await doFetch(u.toString(), {
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": "AuthGuideBot/1.0 (+research; respects robots)",
        Accept: "text/markdown, text/html;q=0.9, text/plain;q=0.8, */*;q=0.1",
      },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      current = new URL(res.headers.get("location") as string, u).toString();
      continue; // re-validated at top of loop
    }
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      return { url: u.toString(), status: res.status, contentMd: "", title: null, publishedAt: null };
    }
    const ctype = (res.headers.get("content-type") || "").toLowerCase();
    if (!res.ok) {
      await res.body?.cancel();
      return { url: u.toString(), status: res.status, contentMd: "", title: null, publishedAt: null };
    }
    const isHtml = ctype.includes("html") || ctype.includes("xhtml");
    const isText = ctype.startsWith("text/") || ctype.includes("markdown") || ctype.includes("json") || ctype.includes("xml") || ctype === "";
    if (!isHtml && !isText) {
      await res.body?.cancel();
      throw new Error(`Unsupported content type "${ctype}"`);
    }
    const body = await readCapped(res, maxBytes);
    let contentMd: string;
    let title: string | null = null;
    let publishedAt: string | null = null;
    const looksHtml = isHtml || /^\s*(<!doctype html|<html)/i.test(body);
    if (looksHtml) {
      const r = htmlToMarkdown(body, u.toString());
      contentMd = r.md;
      title = r.title;
      publishedAt = r.publishedAt;
    } else {
      contentMd = body;
      title = body.match(/^\s*#\s+(.+)$/m)?.[1]?.trim() ?? null;
      publishedAt = extractMarkdownDate(body);
    }
    if (contentMd.length > FETCH_LIMITS.maxContentChars) contentMd = contentMd.slice(0, FETCH_LIMITS.maxContentChars);
    return { url: u.toString(), status: res.status, contentMd, title, publishedAt };
  }
  throw new Error(`Too many redirects (>${maxRedirects})`);
}
