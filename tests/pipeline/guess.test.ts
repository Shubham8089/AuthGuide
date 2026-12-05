import { describe, expect, it, vi } from "vitest";
import { findCandidates, guessDomains, guessToken } from "../../src/lib/pipeline/guess";
import type { RawResult } from "../../src/lib/pipeline/website";

const resolver = async () => ["93.184.216.34"];
const page = (title: string, body = "<p>Welcome to the product</p>", desc = "Contracts made simple") =>
  `<!doctype html><html><head><title>${title}</title><meta name="description" content="${desc}"></head><body>${body}</body></html>`;

function fakeFetch(sites: Record<string, string | number>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const host = new URL(String(input)).hostname;
    const v = sites[host];
    if (v === undefined) throw new Error("ENOTFOUND");
    if (typeof v === "number") return new Response("", { status: v });
    return new Response(v, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }) as typeof fetch;
}

const deps = (sites: Record<string, string | number>) => ({ fetchImpl: fakeFetch(sites), resolver });
const brave = (r: RawResult[] | Error) => vi.fn(async () => { if (r instanceof Error) throw r; return r; });

describe("guessToken", () => {
  it.each([["pactbase", "pactbase"], ["  PactBase ", "pactbase"], ["my-app1", "my-app1"]])("%j -> %s", (i, o) => expect(guessToken(i)).toBe(o));
  it.each(["pact base", "pactbase.in", "ab", "a".repeat(31), "pact_base", ""])("rejects %j", (i) => expect(guessToken(i)).toBeNull());
});

describe("guessDomains", () => {
  it("resolves pactbase.in with title and description", async () => {
    const r = await guessDomains("pactbase", deps({ "pactbase.in": page("PactBase - Contract AI") }));
    expect(r).toEqual([{ domain: "pactbase.in", url: "https://pactbase.in", title: "PactBase - Contract AI", description: "Contracts made simple" }]);
  });
  it("rejects parked / for-sale pages", async () => {
    const r = await guessDomains("pactbase", deps({
      "pactbase.com": page("pactbase.com", "<p>This domain is for sale</p>"),
      "pactbase.io": page("Domain for sale"),
      "pactbase.ai": page("Hi", "<p>Buy this domain today</p>"),
      "pactbase.dev": page("parked free"),
    }));
    expect(r).toEqual([]);
  });
  it("rejects non-2xx, non-HTML and cross-domain redirects; falls back to domain as title", async () => {
    const f = (async (input: RequestInfo | URL) => {
      const host = new URL(String(input)).hostname;
      if (host === "pactbase.com") return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
      if (host === "pactbase.io") return new Response("", { status: 404 });
      if (host === "pactbase.ai") return new Response("", { status: 302, headers: { location: "https://other.example/" } });
      if (host === "other.example") return new Response(page("Other"), { status: 200, headers: { "content-type": "text/html" } });
      if (host === "pactbase.app") return new Response("<html><body><p>Hello</p></body></html>", { status: 200, headers: { "content-type": "text/html" } });
      throw new Error("down");
    }) as typeof fetch;
    const r = await guessDomains("pactbase", { fetchImpl: f, resolver });
    expect(r.map((c) => [c.domain, c.title])).toEqual([["pactbase.app", "pactbase.app"]]);
  });
  it("never throws and respects the overall cap", async () => {
    const hang = (() => new Promise(() => {})) as unknown as typeof fetch;
    expect(await guessDomains("pactbase", { fetchImpl: hang, resolver, totalMs: 20 })).toEqual([]);
  });
});

describe("findCandidates", () => {
  const sites = { "pactbase.in": page("PactBase") };
  it("surfaces pactbase.in even when Brave returns nothing relevant", async () => {
    const s = brave([{ title: "Pact Foundation", url: "https://pact.io/docs", description: "contract testing" }]);
    const r = await findCandidates("pactbase", s, deps(sites));
    expect(r.map((c) => c.domain)).toEqual(["pactbase.in"]);
  });
  it("still returns guesses when Brave is down", async () => {
    const r = await findCandidates("pactbase", brave(new Error("brave 500")), deps(sites));
    expect(r.map((c) => c.domain)).toEqual(["pactbase.in"]);
  });
  it("returns Brave results when all probes fail", async () => {
    const s = brave([{ title: "PactBase", url: "https://www.pactbase.io/x", description: "pactbase tool" }]);
    const r = await findCandidates("pactbase", s, deps({}));
    expect(r.map((c) => c.domain)).toEqual(["pactbase.io"]);
  });
  it("throws only when both sides give nothing and Brave failed", async () => {
    await expect(findCandidates("pactbase", brave(new Error("boom")), deps({}))).rejects.toThrow("boom");
    expect(await findCandidates("pactbase", brave([]), deps({}))).toEqual([]);
  });
  it("caps guessed at 2 preferring the one in Brave, then com/io/in order; max 4 chips, deduped", async () => {
    const all = Object.fromEntries(["com", "io", "in", "ai", "app"].map((t) => [`pactbase.${t}`, page(`PactBase ${t}`)]));
    const s = brave([
      { title: "PactBase", url: "https://pactbase.ai/", description: "pactbase" },
      { title: "x", url: "https://pactbase-docs.net/", description: "pactbase docs" },
      { title: "y", url: "https://pactbase.dev/", description: "pactbase" },
    ]);
    const r = await findCandidates("pactbase", s, deps(all));
    expect(r.length).toBeLessThanOrEqual(4);
    expect(r.slice(0, 2).map((c) => c.domain)).toEqual(["pactbase.ai", "pactbase.com"]);
    expect(new Set(r.map((c) => c.domain)).size).toBe(r.length);
    expect(r.filter((c) => c.domain.startsWith("pactbase.") && ["pactbase.io", "pactbase.in", "pactbase.app"].includes(c.domain)).length).toBe(0);
  });
  it("does not probe for multi-word queries", async () => {
    const f = vi.fn(fakeFetch({ "pact.com": page("x") }));
    const s = brave([{ title: "Pact Base", url: "https://pactbase.in", description: "pact base" }]);
    const r = await findCandidates("pact base", s, { fetchImpl: f, resolver });
    expect(f).not.toHaveBeenCalled();
    expect(r.map((c) => c.domain)).toEqual(["pactbase.in"]);
    expect(s).toHaveBeenCalledTimes(2);
  });
});
