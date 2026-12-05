import { createHash } from "node:crypto";
import { guideBreakdown, guideConfidence, threadKey } from "../confidence";
import type { TClaim, TGuide } from "../schema";
import type { AppInfo, TIntakeAnswers } from "./types";

type Confidence = TClaim["confidence"];
type SourceTier = TClaim["evidence"][number]["sourceTier"];

// ---------- domains ----------
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "ac", "edu"]);

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Naive registrable domain (handles co.uk-style suffixes). */
export function registrableDomain(host: string): string {
  const parts = host.replace(/^www\./, "").toLowerCase().split(".");
  if (parts.length <= 2) return parts.join(".");
  const last = parts[parts.length - 1];
  const second = parts[parts.length - 2];
  if (last.length === 2 && SECOND_LEVEL.has(second)) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

const DEV_COMMUNITY = ["stackoverflow.com", "stackexchange.com", "github.com", "reddit.com", "news.ycombinator.com", "dev.to"];
const COMMUNITY_PREFIX = /^(community|discuss|forum|forums|answers|groups|support-forum)\./;

export function isDevCommunityHost(host: string): boolean {
  return DEV_COMMUNITY.some((d) => host === d || host.endsWith("." + d));
}

export function classifyTier(
  url: string,
  app: Pick<AppInfo, "website" | "docsRoot" | "officialDomains" | "communityDomain">,
): SourceTier {
  const host = hostOf(url);
  if (!host) return "other";
  const official = new Set<string>();
  for (const u of [app.website, app.docsRoot]) {
    const h = u ? hostOf(u) : null;
    if (h) official.add(registrableDomain(h));
  }
  for (const d of app.officialDomains) official.add(registrableDomain(d.replace(/^https?:\/\//, "").split("/")[0]));
  const reg = registrableDomain(host);
  const isOfficialDomain = official.has(reg);
  if (isOfficialDomain && COMMUNITY_PREFIX.test(host)) return "provider_community";
  if (app.communityDomain && (host === app.communityDomain || host.endsWith("." + app.communityDomain))) return "provider_community";
  if (isOfficialDomain) return "official";
  if (isDevCommunityHost(host)) return "dev_community";
  return "other";
}

export function siteLabel(host: string): string {
  const map: Record<string, string> = {
    "stackoverflow.com": "Stack Overflow", "reddit.com": "Reddit", "github.com": "GitHub",
    "news.ycombinator.com": "Hacker News", "dev.to": "DEV",
  };
  return map[registrableDomain(host)] ?? host;
}

export function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return (u.hostname + u.pathname).replace(/\/$/, "");
  } catch {
    return url;
  }
}

export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}

// ---------- confidence helpers (mirrors lib/confidence.ts ordering; kept local so tests need no A-modules) ----------
const ORDER: Confidence[] = ["unknown", "low", "medium", "high"];
export function lowestOf(levels: Confidence[]): Confidence {
  if (levels.length === 0) return "unknown";
  return levels.reduce((a, b) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b));
}

// ---------- claimKeys walking ----------
type Json = unknown;
function walk(node: Json, fn: (arr: string[], owner: Record<string, unknown>) => void) {
  if (Array.isArray(node)) { node.forEach((n) => walk(n, fn)); return; }
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
      if (k === "claimKeys" && Array.isArray(v)) fn(v as string[], obj);
      else walk(v, fn);
    }
  }
}

export function collectClaimKeys(guide: Json): string[] {
  const out = new Set<string>();
  walk(guide, (arr) => arr.forEach((k) => out.add(k)));
  return [...out];
}

export function invalidClaimKeys(guide: Json, valid: Set<string>): string[] {
  return collectClaimKeys(guide).filter((k) => !valid.has(k));
}

/** Remove claimKeys that do not exist (last resort after a failed retry). Mutates and returns guide. */
export function pruneClaimKeys<G>(guide: G, valid: Set<string>): G {
  walk(guide, (arr, owner) => { owner.claimKeys = arr.filter((k) => valid.has(k)); });
  return guide;
}

/**
 * Recompute guide-level confidences in code (the LLM never sets them), using guideConfidence (lib/confidence.ts):
 * - verdict.confidence + verdict.confidenceBreakdown: over ALL distinct claims the guide cites.
 * - alternatives[].confidence: over each alternative's own cited claims.
 * Unknown keys are ignored; no cited claims -> unknown.
 */
export function applyGuideConfidences<G extends Pick<TGuide, "verdict" | "alternatives"> & { quickFacts?: TGuide["quickFacts"] }>(guide: G, claims: TClaim[]): G {
  const byKey = new Map(claims.map((c) => [c.key, c]));
  const pick = (keys: string[]) => [...new Set(keys)].filter((k) => byKey.has(k)).map((k) => byKey.get(k)!);
  const cited = pick([...collectClaimKeys(guide), ...guide.verdict.claimKeys]);
  guide.verdict.confidence = guideConfidence(cited);
  guide.verdict.confidenceBreakdown = guideBreakdown(cited);
  for (const alt of guide.alternatives) alt.confidence = guideConfidence(pick(alt.claimKeys));
  applyQuickFactTrust(guide, claims);
  return guide;
}

/** A claim may back a yes/no quick fact: verified official quote, or >=2 independent community sources (verified quotes). */
export function claimBacksQuickFact(c: TClaim): boolean {
  const sup = c.evidence.filter((e) => e.stance === "supports");
  if (sup.some((e) => e.sourceTier === "official" && e.quoteVerified && !!e.quote)) return true;
  const comm = new Set(sup.filter((e) => (e.sourceTier === "provider_community" || e.sourceTier === "dev_community") && e.quoteVerified && !!e.quote).map((e) => threadKey(e.sourceUrl)));
  return comm.size >= 2;
}

/** Quick facts that deterministic page scans can back: fact key -> claim key (see detect.ts). */
const DETECTED_FACTS = { selfServeSignup: "quickfacts.signup", freeTier: "quickfacts.free_tier", sandbox: "quickfacts.sandbox" } as const;
const WEAK_FACTS: Record<string, string> = { selfServeSignup: "quickfacts.signup_weak", sandbox: "quickfacts.sandbox_weak" };
export const NONE_FOUND_NOTE = "None found in docs";
export const WEAK_NOTE = "Mentioned only; unclear";

/**
 * Downgrade unsupported yes/no to unknown and compute per-fact confidence from cited claims. Never LLM-set. Idempotent.
 * Detected facts (sign-up, free tier, sandbox): a verified keyword-hit claim turns Unknown into Yes; no hit stays Unknown ("None found in docs").
 */
export function applyQuickFactTrust<G extends { quickFacts?: TGuide["quickFacts"] }>(guide: G, claims: TClaim[]): G {
  const qf = guide.quickFacts as Record<string, { answer: "yes" | "no" | "unknown"; note: string; claimKeys: string[]; confidence?: Confidence } | undefined> | undefined;
  if (!qf) return guide;
  const byKey = new Map(claims.map((c) => [c.key, c]));
  for (const [fk, ck] of Object.entries(DETECTED_FACTS)) {
    qf[fk] ??= { answer: "unknown", note: NONE_FOUND_NOTE, claimKeys: [] };
    const f = qf[fk]!, hit = byKey.get(ck);
    if (f.answer === "unknown" && hit && claimBacksQuickFact(hit)) {
      f.answer = "yes"; f.note = "Found in docs"; f.claimKeys = [...new Set([...f.claimKeys, ck])];
    }
  }
  for (const k of Object.keys(qf)) {
    const f = qf[k];
    if (!f) continue;
    const cited = [...new Set(f.claimKeys)].filter((x) => byKey.has(x)).map((x) => byKey.get(x)!);
    f.claimKeys = cited.map((c) => c.key);
    if (f.answer !== "unknown" && !cited.some(claimBacksQuickFact)) { f.answer = "unknown"; f.note = "Not verified"; }
    if (f.answer === "unknown" && cited.length === 0 && k in DETECTED_FACTS) f.note = WEAK_FACTS[k] && byKey.has(WEAK_FACTS[k]) ? WEAK_NOTE : NONE_FOUND_NOTE;
    f.confidence = f.answer === "unknown" ? "unknown" : guideConfidence(cited);
  }
  return guide;
}

// ---------- intake ----------
export function normalizeIntake(intake: TIntakeAnswers | null | undefined): TIntakeAnswers {
  const out: TIntakeAnswers = {};
  for (const k of Object.keys(intake ?? {}).sort()) {
    const v = (intake as TIntakeAnswers)[k];
    if (Array.isArray(v)) { const a = [...new Set(v)].sort(); if (a.length) out[k] = a; }
    else if (typeof v === "string" && v.trim() !== "") out[k] = v.trim();
  }
  return out;
}
export function intakeHash(intake: TIntakeAnswers | null | undefined): string {
  return createHash("sha256").update(JSON.stringify(normalizeIntake(intake))).digest("hex");
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function pool<T, R>(items: T[], size: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
