import { describe, expect, it } from "vitest";
import { addAuthPage, authHintOf, filterCandidates, newAuthSignals, normalizeWebsite, rankCandidates, scoreCandidate } from "../../src/lib/pipeline/website";
import { discoverUrls } from "../../src/lib/pipeline/discover";
import { resolveApp } from "../../src/lib/pipeline/resolve";
import { RunContext } from "../../src/lib/pipeline/context";
import type { AppInfo } from "../../src/lib/pipeline/types";
import { fakeCallJSON, makeDeps, memStore } from "./helpers";

describe("normalizeWebsite", () => {
  it.each([
    ["pactbase.in", "https://pactbase.in"],
    ["  PactBase.IN ", "https://pactbase.in"],
    ["www.pactbase.in/docs?x=1", "https://pactbase.in"],
    ["http://pactbase.in:8080/a", "https://pactbase.in"],
    ["https://docs.pactbase.co.uk/x#y", "https://docs.pactbase.co.uk"],
  ])("%s -> %s", (i, o) => expect(normalizeWebsite(i)).toBe(o));
  it.each(["", "pactbase", "a b.com", "javascript:alert(1)", "ftp://x.com", "https://u:p@x.com", "127.0.0.1", "[::1]", "x.123", "mailto:a@b.com"])("rejects %j", (i) => expect(normalizeWebsite(i)).toBeNull());
});

describe("filterCandidates", () => {
  const r = (url: string, title = "t") => ({ url, title, description: "d" });
  it("skips social/wiki/news, dedupes by domain, caps at 4", () => {
    const out = filterCandidates([
      r("https://www.linkedin.com/company/pactbase"), r("https://en.wikipedia.org/wiki/Pactbase"), r("https://reddit.com/r/x"),
      r("https://pactbase.in/"), r("https://docs.pactbase.in/api"), r("https://pactbase.com/"), r("https://pact.io"), r("https://a.com"), r("https://b.com"),
    ], "pactbase");
    expect(out.map((c) => c.domain)).toEqual(["pactbase.in", "pactbase.com", "pact.io", "a.com"]);
    expect(out[0].url).toBe("https://pactbase.in");
  });
  it("keeps a blocked domain when the query is about it", () => {
    expect(filterCandidates([r("https://github.com/")], "github").map((c) => c.domain)).toEqual(["github.com"]);
    expect(filterCandidates([r("https://github.com/")], "pactbase")).toEqual([]);
  });
  it("strips tags and ignores non-http urls", () => {
    const out = filterCandidates([{ url: "https://x.io", title: "<b>X</b> &amp; Co", description: "<i>hi</i>" }, r("ftp://y.io")], "x");
    expect(out).toEqual([{ domain: "x.io", url: "https://x.io", title: "X & Co", description: "hi" }]);
  });
});

describe("auth detection", () => {
  it("api key only when no OAuth pages", () => {
    const s = newAuthSignals();
    addAuthPage(s, "https://d/a", "Create an API key in Settings.");
    addAuthPage(s, "https://d/b", "Send the key as a Bearer token.");
    expect(authHintOf(s)).toBe("api_key_only");
  });
  it("both, and dedupes by url", () => {
    const s = newAuthSignals();
    for (const u of ["a", "b"]) addAuthPage(s, u, "Register an OAuth 2.0 app. Or use an API key.");
    addAuthPage(s, "a", "OAuth");
    expect(s.oauthPages).toBe(2);
    expect(authHintOf(s)).toBe("both");
  });
  it("a 'no OAuth' statement demotes weak OAuth signals", () => {
    const s = newAuthSignals();
    addAuthPage(s, "a", "We do not support OAuth. Use an API key.");
    addAuthPage(s, "b", "Sign in with OAuth in the dashboard. Create an API key.");
    expect(authHintOf(s)).toBe("api_key_only");
  });
  it("unknown without signals", () => expect(authHintOf(newAuthSignals())).toBe("unknown"));
});

describe("website mode", () => {
  it("resolve skips the LLM and search, and uses the domain", async () => {
    const store = memStore();
    let llm = 0, search = 0;
    const deps = makeDeps({ store, callJSON: fakeCallJSON(() => { llm++; return {}; }), braveSearch: async () => { search++; return []; } });
    const r = await resolveApp(new RunContext("j", deps), "Pactbase", false, "https://pactbase.in");
    expect(llm + search).toBe(0);
    if (r.cached) throw new Error("unexpected cache hit");
    expect(r.app).toMatchObject({ slug: "pactbase", name: "Pactbase", website: "https://pactbase.in", userWebsite: true });
    expect(store.mem.apps.get("pactbase")?.website).toBe("https://pactbase.in");
  });

  it("discover probes docs hosts, llms.txt and site: queries", async () => {
    const pages: Record<string, string> = {
      "https://pactbase.in": "# Pactbase home\n[Docs](https://docs.pactbase.in) and [Pricing](https://pactbase.in/pricing) for all teams here",
      "https://docs.pactbase.in": "# Docs\n[Authentication](https://docs.pactbase.in/authentication) create an API key from settings page",
      "https://docs.pactbase.in/llms.txt": "- [API keys](https://docs.pactbase.in/api-keys): how to create keys for the REST API today",
    };
    const queries: string[] = [];
    const deps = makeDeps({
      store: memStore(),
      braveSearch: async (q) => { queries.push(q); return q.includes("api key") ? [{ title: "Keys", url: "https://docs.pactbase.in/keys", description: "" }] : []; },
      safeFetch: async (url) => (pages[url] ? { url, status: 200, contentMd: pages[url], title: "T", publishedAt: null } : { url, status: 404, contentMd: "", title: null, publishedAt: null }),
    });
    const app: AppInfo = { id: "i", slug: "pactbase", name: "Pactbase", website: "https://pactbase.in", docsRoot: null, category: null, summary: "", officialDomains: ["pactbase.in"], communityDomain: null, userWebsite: true };
    const urls = await discoverUrls(new RunContext("j", deps), app);
    expect(urls).toEqual(expect.arrayContaining(["https://docs.pactbase.in/", "https://docs.pactbase.in/authentication", "https://docs.pactbase.in/api-keys", "https://docs.pactbase.in/keys"]));
    expect(app.docsRoot).toBe("https://docs.pactbase.in");
    expect(queries).toEqual(expect.arrayContaining(["site:pactbase.in oauth", "site:docs.pactbase.in api key", "site:docs.pactbase.in authentication", "site:pactbase.in developer"]));
  });
});

describe("scoreCandidate / rankCandidates", () => {
  const r = (url: string, title = "t", description = "d") => ({ url, title, description });
  const c = (domain: string, title = "t", description = "d") => ({ domain, url: `https://${domain}`, title, description });
  it("+3 when domain label contains the query or vice versa, +1 for whole-word title/description", () => {
    expect(scoreCandidate(c("pactbase.in"), "Pactbase")).toBe(3);
    expect(scoreCandidate(c("pactbase.in", "Pactbase | Contracts"), "pactbase")).toBe(4);
    expect(scoreCandidate(c("pact.io", "Pact"), "pactbase")).toBe(0);
    expect(scoreCandidate(c("acme.com"), "acme crm")).toBe(3); // label contained in query
    expect(scoreCandidate(c("nyc.gov", "About the Pactbaseline"), "pactbase")).toBe(0); // not a whole word
    expect(scoreCandidate(c("x.com", "Try Pactbase today"), "pactbase")).toBe(1);
    expect(scoreCandidate(c("ab.com"), "ab")).toBe(0); // too short to match on label
  });
  it("drops noise, collapses subdomains and ranks the real site first", () => {
    const out = rankCandidates([
      r("https://pact.io"), r("https://nyc.gov/x"), r("https://docs.pactbase.in/api"), r("https://pactbase.in/"), r("https://pactbase.com/"), r("https://b.com"),
    ], "Pactbase");
    expect(out.map((x) => x.domain)).toEqual(["pactbase.in", "pactbase.com"]);
  });
  it("tops up to 2 with unscored results when only one scores", () => {
    const out = rankCandidates([r("https://pact.io"), r("https://pactbase.in"), r("https://nyc.gov")], "pactbase");
    expect(out.map((x) => x.domain)).toEqual(["pactbase.in", "pact.io"]);
  });
  it("returns nothing when nothing scores, and caps at 4", () => {
    expect(rankCandidates([r("https://pact.io"), r("https://nyc.gov")], "pactbase")).toEqual([]);
    const many = ["a", "b", "c", "d", "e"].map((x) => r(`https://pactbase${x}.com`));
    expect(rankCandidates(many, "pactbase")).toHaveLength(4);
  });
});
