import { describe, expect, it } from "vitest";
import { composioClaim, COMPOSIO_CLAIM_KEY, COMPOSIO_URL, matchToolkit, parseManagedToolkits } from "../../src/lib/pipeline/composio";
import { SYNTH_SYSTEM } from "../../src/lib/pipeline/prompts";
import { RunContext } from "../../src/lib/pipeline/context";
import type { AppInfo } from "../../src/lib/pipeline/types";
import { makeDeps, memStore } from "./helpers";

const PAGE = `# Managed OAuth apps

Composio can provide the OAuth app that your users authorize when they connect a toolkit. ${"Filler text. ".repeat(20)}

## Composio-managed OAuth available (3)

| Toolkit | Slug |
|---------|------|
| [Attio](/toolkits/attio.md) | \`ATTIO\` |
| [Google Calendar](/toolkits/googlecalendar.md) | \`GOOGLECALENDAR\` |
| [Cal](/toolkits/cal.md) | \`CAL\` |

## Custom OAuth required (1)

| Toolkit | Slug |
|---------|------|
| [Zendesk](/toolkits/zendesk.md) | \`ZENDESK\` |
`;

const app = (name: string, website: string | null = null): AppInfo => ({
  id: "a1", slug: name.toLowerCase(), name, website, docsRoot: null, category: null, summary: "", officialDomains: [], communityDomain: null,
});

function ctxWith(safeFetch: (u: string) => Promise<any>) {
  const store = memStore();
  const urls: string[] = [];
  const deps = makeDeps({ store, safeFetch: async (u) => { urls.push(u); return safeFetch(u); } });
  return { ctx: new RunContext("job1", deps), urls, store };
}
const ok = (contentMd: string) => async (url: string) => ({ url, status: 200, contentMd, title: "x", publishedAt: null });

describe("composio parsing/matching", () => {
  it("parses only the available section", () => {
    expect(parseManagedToolkits(PAGE).map((t) => t.slug)).toEqual(["ATTIO", "GOOGLECALENDAR", "CAL"]);
  });
  it("matches by exact normalized name or domain, not substrings", () => {
    const list = parseManagedToolkits(PAGE);
    expect(matchToolkit(app("Google  Calendar"), list)?.slug).toBe("GOOGLECALENDAR");
    expect(matchToolkit(app("Acme", "https://www.attio.com"), list)?.slug).toBe("ATTIO");
    expect(matchToolkit(app("Calendar"), list)).toBeNull();
    expect(matchToolkit(app("Zendesk"), list)).toBeNull();
  });
});

describe("composioClaim", () => {
  it("listed: adds the claim with the verified row quote, Composio source", async () => {
    const { ctx, urls } = ctxWith(ok(PAGE));
    const r = await composioClaim(ctx, app("Attio"));
    expect(urls).toEqual([COMPOSIO_URL]);
    expect(r?.claim.key).toBe(COMPOSIO_CLAIM_KEY);
    expect(r?.claim.section).toBe("alternatives");
    expect(r?.claim.quote).toBe("| [Attio](/toolkits/attio.md) | `ATTIO` |");
    expect(PAGE).toContain(r!.claim.quote!);
    expect(r?.claim.statement).toMatch(/third-party managed-auth vendor/);
    expect(r?.source.site).toBe("docs.composio.dev");
    expect(r?.source.tier).toBe("official");
    expect(r?.source.title).toMatch(/not the app's provider/);
  });
  it("not listed: nothing", async () => {
    const { ctx } = ctxWith(ok(PAGE));
    expect(await composioClaim(ctx, app("Zendesk"))).toBeNull();
  });
  it("page unreadable (404, html, throw, tiny): nothing", async () => {
    for (const f of [
      async (url: string) => ({ url, status: 404, contentMd: "", title: null, publishedAt: null }),
      ok("<!DOCTYPE html><html>" + "x".repeat(400) + "</html>"),
      async () => { throw new Error("blocked"); },
      ok("| [Attio](/toolkits/attio.md) | `ATTIO` |"),
    ]) {
      const { ctx } = ctxWith(f);
      expect(await composioClaim(ctx, app("Attio"))).toBeNull();
    }
  });
});

describe("synthesis prompt", () => {
  it("carries the Composio rules", () => {
    expect(SYNTH_SYSTEM).toContain("alternatives.managed_oauth_composio");
    expect(SYNTH_SYSTEM).toContain("Managed OAuth (Composio)");
  });
});
