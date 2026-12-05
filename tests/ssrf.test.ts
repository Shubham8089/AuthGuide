import { describe, it, expect } from "vitest";
import { isBlockedIp, assertSafeUrl, safeFetch, SsrfError, parseLlmsTxt, htmlToMarkdown, extractMarkdownDate } from "../src/lib/fetcher";

const pub = async () => ["93.184.216.34"];

describe("isBlockedIp", () => {
  it.each([
    "127.0.0.1", "127.255.255.254", "10.0.0.1", "10.255.1.1", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "169.254.169.254", "169.254.0.1", "0.0.0.0", "100.64.0.1", "100.127.255.255", "224.0.0.1", "255.255.255.255",
    "198.18.0.1", "192.0.0.1", "::", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "::ffff:169.254.169.254", "64:ff9b::7f00:1",
    "2002:7f00:1::1", "2001:db8::1",
  ])("blocks %s", (ip) => expect(isBlockedIp(ip)).toBe(true));

  it.each(["93.184.216.34", "8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "100.63.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8", "2001:4860:4860::8888"])(
    "allows %s",
    (ip) => expect(isBlockedIp(ip)).toBe(false),
  );

  it("blocks non-IP and malformed", () => {
    expect(isBlockedIp("example.com")).toBe(true);
    expect(isBlockedIp("999.1.1.1")).toBe(true);
  });
});

describe("assertSafeUrl", () => {
  it("allows public https", async () => {
    const u = await assertSafeUrl("https://docs.example.com/a", pub);
    expect(u.hostname).toBe("docs.example.com");
  });
  it.each([
    "http://example.com/", "ftp://example.com/", "file:///etc/passwd", "gopher://x/", "javascript:alert(1)", "data:text/html,hi",
  ])("blocks scheme %s", async (u) => {
    await expect(assertSafeUrl(u, pub)).rejects.toBeInstanceOf(SsrfError);
  });
  it.each([
    "https://127.0.0.1/", "https://[::1]/", "https://169.254.169.254/latest/meta-data/", "https://10.1.2.3/",
    "https://2130706433/", "https://0x7f.0.0.1/", "https://localhost/", "https://foo.localhost/", "https://metadata.google.internal/",
    "https://svc.internal/", "https://[::ffff:7f00:1]/", "https://user:pw@example.com/", "https://example.com:8443/", "https://192.168.0.1:443/",
  ])("blocks %s", async (u) => {
    await expect(assertSafeUrl(u, pub)).rejects.toBeInstanceOf(SsrfError);
  });
  it("blocks hostnames resolving to private IPs (DNS rebinding style)", async () => {
    await expect(assertSafeUrl("https://evil.example.com/", async () => ["127.0.0.1"])).rejects.toThrow(/blocked/i);
  });
  it("blocks if ANY resolved address is private", async () => {
    await expect(assertSafeUrl("https://evil.example.com/", async () => ["93.184.216.34", "10.0.0.5"])).rejects.toBeInstanceOf(SsrfError);
  });
  it("blocks unresolvable hosts and invalid URLs", async () => {
    await expect(assertSafeUrl("https://nope.example.com/", async () => { throw new Error("ENOTFOUND"); })).rejects.toBeInstanceOf(SsrfError);
    await expect(assertSafeUrl("not a url", pub)).rejects.toBeInstanceOf(SsrfError);
  });
});

const html = (body: string, head = "") => `<!doctype html><html><head><title>T</title>${head}</head><body>${body}</body></html>`;
const resp = (body: string, init: ResponseInit & { ctype?: string } = {}) =>
  new Response(body, { status: init.status ?? 200, headers: { "content-type": init.ctype ?? "text/html", ...(init.headers as Record<string, string>) } });

describe("safeFetch (mocked network)", () => {
  it("converts HTML to markdown and extracts the published date", async () => {
    const p = "<p>" + "OAuth apps require review before public use. ".repeat(10) + "</p>";
    const page = html(`<article><h1>Guide</h1>${p}</article>`, '<meta property="article:published_time" content="2026-03-01T10:00:00Z">');
    const r = await safeFetch("https://docs.example.com/x", { resolver: pub, fetchImpl: async () => resp(page) });
    expect(r.status).toBe(200);
    expect(r.contentMd).toMatch(/OAuth apps require review/);
    expect(r.publishedAt).toBe("2026-03-01T10:00:00.000Z");
    expect(r.title).toBeTruthy();
  });
  it("passes markdown through and reads frontmatter date", async () => {
    const md = "---\ntitle: X\nlastmod: 2026-01-02\n---\n# Hello\nBody";
    const r = await safeFetch("https://docs.example.com/x.md", { resolver: pub, fetchImpl: async () => resp(md, { ctype: "text/markdown" }) });
    expect(r.contentMd).toBe(md);
    expect(r.publishedAt).toBe("2026-01-02T00:00:00.000Z");
  });
  it("re-checks every redirect hop and blocks redirects to private hosts", async () => {
    let calls = 0;
    const fetchImpl = (async (u: string) => {
      calls++;
      if (String(u).includes("start")) return new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest" } });
      return resp("secret");
    }) as unknown as typeof fetch;
    await expect(safeFetch("https://docs.example.com/start", { resolver: pub, fetchImpl })).rejects.toBeInstanceOf(SsrfError);
    expect(calls).toBe(1);
  });
  it("blocks redirects to non-https and to hosts that resolve privately", async () => {
    const f1 = (async () => new Response(null, { status: 301, headers: { location: "http://docs.example.com/" } })) as unknown as typeof fetch;
    await expect(safeFetch("https://docs.example.com/a", { resolver: pub, fetchImpl: f1 })).rejects.toBeInstanceOf(SsrfError);
    const resolver = async (h: string) => (h === "internal.example.com" ? ["10.0.0.1"] : ["93.184.216.34"]);
    const f2 = (async () => new Response(null, { status: 302, headers: { location: "https://internal.example.com/" } })) as unknown as typeof fetch;
    await expect(safeFetch("https://docs.example.com/a", { resolver, fetchImpl: f2 })).rejects.toBeInstanceOf(SsrfError);
  });
  it("follows safe redirects up to the cap, then fails", async () => {
    let n = 0;
    const loop = (async () => { n++; return new Response(null, { status: 302, headers: { location: `https://docs.example.com/r${n}` } }); }) as unknown as typeof fetch;
    await expect(safeFetch("https://docs.example.com/a", { resolver: pub, fetchImpl: loop })).rejects.toThrow(/redirect/i);
    expect(n).toBe(4); // initial + 3 redirects
    const ok = (async (u: string) => (String(u).endsWith("/a") ? new Response(null, { status: 302, headers: { location: "/b" } }) : resp("# ok", { ctype: "text/plain" }))) as unknown as typeof fetch;
    const r = await safeFetch("https://docs.example.com/a", { resolver: pub, fetchImpl: ok });
    expect(r.url).toBe("https://docs.example.com/b");
  });
  it("enforces the size cap", async () => {
    const big = "x".repeat(5000);
    await expect(safeFetch("https://docs.example.com/a", { resolver: pub, maxBytes: 1000, fetchImpl: async () => resp(big, { ctype: "text/plain" }) })).rejects.toThrow(/exceeded|too large/i);
  });
  it("returns status with empty content on 404 and rejects binary types", async () => {
    const r = await safeFetch("https://docs.example.com/a", { resolver: pub, fetchImpl: async () => resp("nope", { status: 404 }) });
    expect(r.status).toBe(404);
    expect(r.contentMd).toBe("");
    await expect(safeFetch("https://docs.example.com/a", { resolver: pub, fetchImpl: async () => resp("%PDF", { ctype: "application/pdf" }) })).rejects.toThrow(/content type/i);
  });
  it("never calls fetch for blocked URLs", async () => {
    let called = false;
    const fetchImpl = (async () => { called = true; return resp("x"); }) as unknown as typeof fetch;
    await expect(safeFetch("http://docs.example.com/", { resolver: pub, fetchImpl })).rejects.toBeInstanceOf(SsrfError);
    await expect(safeFetch("https://127.0.0.1/", { resolver: pub, fetchImpl })).rejects.toBeInstanceOf(SsrfError);
    expect(called).toBe(false);
  });
});

describe("helpers", () => {
  it("parseLlmsTxt resolves relative links", () => {
    const r = parseLlmsTxt("# Docs\n- [OAuth](/auth/oauth.md): how\n- [Abs](https://x.com/a)", "https://docs.example.com/llms.txt");
    expect(r).toEqual([
      { title: "OAuth", url: "https://docs.example.com/auth/oauth.md" },
      { title: "Abs", url: "https://x.com/a" },
    ]);
  });
  it("htmlToMarkdown falls back to body for short pages and finds JSON-LD dates", () => {
    const r = htmlToMarkdown(
      html("<main><h2>Scopes</h2><p>read:jira-work</p></main>", '<script type="application/ld+json">{"@type":"Article","datePublished":"2025-05-05"}</script>'),
      "https://d.example.com/",
    );
    expect(r.md).toMatch(/read:jira-work/);
    expect(r.publishedAt).toBe("2025-05-05T00:00:00.000Z");
  });
  it("extractMarkdownDate returns null when absent", () => {
    expect(extractMarkdownDate("# Title\nno date")).toBeNull();
  });
});
