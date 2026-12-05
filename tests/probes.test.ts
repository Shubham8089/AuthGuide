import { describe, expect, it, vi } from "vitest";
import { classifyAuthorize, makeProbeFn, observationsToExtracted, runProbes, type ProbeFn } from "../src/lib/probes";
import { mergeCandidates } from "../src/lib/pipeline/synthesize";
import { verifyAndScore } from "../src/lib/pipeline/verify";
import { RunContext } from "../src/lib/pipeline/context";
import { finalizeGuide } from "../src/lib/pipeline/drafts";
import type { ExtractedClaim, FetchedSource } from "../src/lib/pipeline/types";
import { GUIDE_DRAFT, makeDeps, memStore } from "./pipeline/helpers";

const official = (u: string) => new URL(u).hostname.endsWith("example.com");
const now = () => new Date("2026-12-05T10:00:00Z");
const doc: FetchedSource = { url: "https://developers.example.com/oauth", title: "t", tier: "official", site: "developers.example.com", publishedAt: null, contentMd: "Authorize at https://auth.example.com/oauth/authorize", status: 200 };
const authClaim: ExtractedClaim = { source: doc, claim: { key: "registration.authorize_url", section: "registration", statement: "Authorize endpoint is https://auth.example.com/oauth/authorize.", claimType: "hard_fact", quote: "Authorize at https://auth.example.com/oauth/authorize", stance: "supports" } };
const res = (status: number, body = "", headers: Record<string, string> = {}) => ({ status, headers, body });

describe("classifyAuthorize", () => {
  it("classifies the four outcomes", () => {
    expect(classifyAuthorize(res(302, "", { location: "https://x.example.com/cb?error=invalid_client" }))).toBe("rejects unknown client");
    expect(classifyAuthorize(res(400, '{"error":"invalid_client"}'))).toBe("rejects unknown client");
    expect(classifyAuthorize(res(302, "", { location: "https://x.example.com/login?next=1" }))).toBe("login/consent page");
    expect(classifyAuthorize(res(200, "<html>Sign in</html>"))).toBe("login/consent page");
    expect(classifyAuthorize(res(404))).toBe("not found");
    expect(classifyAuthorize(res(403, "Attention Required"))).toBe("blocked");
    expect(classifyAuthorize(res(429))).toBe("blocked");
  });
});

describe("runProbes", () => {
  it("probes well-known + authorize with a fake client, max 3 requests, and records tested observations", async () => {
    const urls: string[] = [];
    const probe: ProbeFn = async (u) => {
      urls.push(u);
      if (u.includes("oauth-authorization-server")) return res(404);
      if (u.includes("openid-configuration")) return res(200, JSON.stringify({ issuer: "https://example.com", authorization_endpoint: "https://auth.example.com/oauth/authorize" }), { "content-type": "application/json" });
      return res(302, "", { location: "https://auth.example.com/cb?error=invalid_client" });
    };
    const obs = await runProbes({ probe, origin: "https://example.com", claims: [authClaim], isOfficialUrl: official, now });
    expect(urls).toHaveLength(3);
    expect(urls[2]).toContain("client_id=authguide-probe");
    expect(urls[2]).toContain("response_type=code");
    expect(urls[2]).toContain(encodeURIComponent("https://example.com/cb"));
    expect(obs.map((o) => o.key)).toEqual(["tested.oauth_metadata", "tested.openid_config", "tested.authorize_endpoint"]);
    expect(obs[2].statement).toContain("2026-12-05");
    expect(obs[2].statement).toContain("rejects unknown client");
  });
  it("skips non-official hosts and produces no claim on probe failure", async () => {
    const probe = vi.fn<ProbeFn>(async () => { throw new Error("timeout"); });
    const obs = await runProbes({ probe, origin: "https://example.com", claims: [authClaim], isOfficialUrl: official, now });
    expect(obs).toEqual([]);
    expect(probe.mock.calls.length).toBeLessThanOrEqual(3);
    const off = vi.fn<ProbeFn>(async () => res(200));
    await runProbes({ probe: off, origin: "https://evil.test", claims: [], isOfficialUrl: official, now });
    expect(off).not.toHaveBeenCalled();
  });
  it("ignores an authorize URL on a non-official host", async () => {
    const bad: ExtractedClaim = { ...authClaim, claim: { ...authClaim.claim, statement: "Authorize at https://evil.test/authorize", quote: "https://evil.test/authorize" } };
    const probe = vi.fn<ProbeFn>(async () => res(404));
    await runProbes({ probe, origin: null, claims: [bad], isOfficialUrl: official, now });
    expect(probe).not.toHaveBeenCalled();
  });
  it("yields tested, High-confidence, verified claims that pass the pipeline verify step", async () => {
    const probe: ProbeFn = async () => res(302, "", { location: "https://auth.example.com/cb?error=invalid_client" });
    const obs = await runProbes({ probe, origin: null, claims: [authClaim], isOfficialUrl: official, now });
    const { claims, sources } = observationsToExtracted(obs);
    const merged = mergeCandidates(claims);
    expect(merged[0].tested).toBe(true);
    const ctx = new RunContext("j", makeDeps({ store: memStore() }));
    const guide = finalizeGuide(GUIDE_DRAFT([merged[0].key, merged[0].key]) as never, "x", null);
    const r = verifyAndScore(ctx, merged, guide, sources);
    expect(r.claims[0]).toMatchObject({ key: "tested.authorize_endpoint", tested: true, confidence: "high" });
    expect(r.claims[0].evidence[0]).toMatchObject({ quoteVerified: true, sourceDate: "2026-12-05T10:00:00.000Z" });
  });
});

describe("makeProbeFn", () => {
  it("uses manual redirects, the probe UA, and the SSRF guard", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 302, headers: { location: "https://elsewhere.example.com/" } }));
    const probe = makeProbeFn({ fetchImpl: fetchImpl as never, resolver: async () => ["93.184.216.34"] });
    const r = await probe("https://auth.example.com/authorize?client_id=authguide-probe");
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe("https://elsewhere.example.com/");
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.redirect).toBe("manual");
    expect((init.headers as Record<string, string>)["User-Agent"]).toBe("AuthGuideProbe/1.0");
    await expect(makeProbeFn({ fetchImpl: fetchImpl as never, resolver: async () => ["10.0.0.1"] })("https://internal.example.com/x")).rejects.toThrow();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
