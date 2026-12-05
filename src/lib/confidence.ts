// Confidence rubric (specs §10.2). Pure functions; the LLM never sets confidence.
import type { TClaim } from "./schema";

export type ConfidenceLevel = "high" | "medium" | "low" | "unknown";
type Ev = TClaim["evidence"][number];
type ClaimInput = Omit<TClaim, "confidence" | "confidenceReasons">;

const FRESH_MONTHS = 24;
const ORDER: ConfidenceLevel[] = ["unknown", "low", "medium", "high"];

export function dropLevel(level: ConfidenceLevel): ConfidenceLevel {
  const i = ORDER.indexOf(level);
  return ORDER[Math.max(0, i - 1)];
}

/** Lowest confidence in a list (used for verdict.confidence). Empty -> unknown. */
export function lowestConfidence(levels: ConfidenceLevel[]): ConfidenceLevel {
  if (levels.length === 0) return "unknown";
  return levels.reduce((a, b) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b));
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return url;
  }
}

/** Key identifying a "thread": two answers in the same thread count as one source. */
export function threadKey(url: string): string {
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, "").toLowerCase();
    const p = u.pathname.replace(/\/+$/, "");
    let m: RegExpMatchArray | null;
    if (/(^|\.)stackoverflow\.com$|stackexchange\.com$/.test(h) && (m = p.match(/^\/(?:q|questions|a)\/(\d+)/))) {
      return `${h}/q/${m[1]}`;
    }
    if (/(^|\.)reddit\.com$/.test(h) && (m = p.match(/^\/r\/([^/]+)\/comments\/([^/]+)/))) {
      return `${h}/r/${m[1].toLowerCase()}/${m[2]}`;
    }
    if (h === "github.com" && (m = p.match(/^\/([^/]+\/[^/]+)\/(issues|discussions|pull)\/(\d+)/))) {
      return `${h}/${m[1].toLowerCase()}/${m[2]}/${m[3]}`;
    }
    if (h === "news.ycombinator.com") {
      const id = u.searchParams.get("id");
      if (id) return `${h}/item/${id}`;
    }
    return `${h}${p}`.toLowerCase();
  } catch {
    return url;
  }
}

export function isFresh(ev: Pick<Ev, "sourceTier" | "sourceDate">, now: Date = new Date()): boolean {
  if (!ev.sourceDate) return ev.sourceTier === "official"; // official: assumed current; community unknown date: stale
  const d = new Date(ev.sourceDate);
  if (Number.isNaN(d.getTime())) return ev.sourceTier === "official";
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - FRESH_MONTHS);
  return d.getTime() >= cutoff.getTime();
}

const isCommunity = (e: Ev) => e.sourceTier === "provider_community" || e.sourceTier === "dev_community";

function independent(evs: Ev[]): Ev[] {
  const seen = new Set<string>();
  const out: Ev[] = [];
  for (const e of evs) {
    const k = threadKey(e.sourceUrl);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(e);
    }
  }
  return out;
}

export function scoreClaim(
  claim: ClaimInput,
  now: Date = new Date(),
): { confidence: ConfidenceLevel; reasons: string[]; conflict: boolean } {
  const evidence = claim.evidence ?? [];
  const supports = evidence.filter((e) => e.stance === "supports");
  const contradicts = evidence.filter((e) => e.stance === "contradicts");
  const reasons: string[] = [];

  // Conflict: any official contradiction, or >=2 independent community contradictions.
  const officialContra = contradicts.filter((e) => e.sourceTier === "official");
  const communityContra = independent(contradicts.filter(isCommunity));
  const conflict = officialContra.length > 0 || communityContra.length >= 2;

  const officialSupports = supports.filter((e) => e.sourceTier === "official");
  const verifiedOfficialFresh = officialSupports.filter((e) => e.quoteVerified && !!e.quote && isFresh(e, now));
  const communitySupports = supports.filter(isCommunity);
  const freshVerifiedCommunity = independent(
    communitySupports.filter((e) => e.quoteVerified && !!e.quote && isFresh(e, now)),
  );
  const independentCommunityAll = independent(communitySupports);

  let level: ConfidenceLevel;

  if (supports.length === 0) {
    if (evidence.length === 0) {
      level = "unknown";
      reasons.push("No evidence found");
    } else {
      level = "low";
      reasons.push("Only contradicting evidence found; nothing supports this claim");
    }
  } else if (verifiedOfficialFresh.length > 0 && !conflict) {
    level = "high";
    reasons.push(`Official doc quote verified (${host(verifiedOfficialFresh[0].sourceUrl)})`);
  } else if (officialSupports.length > 0) {
    level = "medium";
    if (verifiedOfficialFresh.length === 0) {
      const anyVerified = officialSupports.some((e) => e.quoteVerified && !!e.quote);
      if (!anyVerified) reasons.push("Official source found but quote not verified (paraphrase or inference)");
      else reasons.push("Official source is stale (older than 24 months)");
    }
    // Corroboration bonus: official Medium + >=2 independent community sources agreeing -> High.
    if (!conflict && freshVerifiedCommunity.length >= 2) {
      level = "high";
      reasons.push(`Corroborated by ${freshVerifiedCommunity.length} independent community sources`);
    }
  } else if (freshVerifiedCommunity.length >= 2) {
    level = "medium";
    reasons.push(`No official source; ${freshVerifiedCommunity.length} independent fresh community sources with verified quotes`);
  } else {
    level = "low";
    if (communitySupports.length > 0) {
      reasons.push(
        independentCommunityAll.length >= 2
          ? "Community sources only, but quotes unverified or stale"
          : "Only one community source",
      );
    } else if (supports.every((e) => e.sourceTier === "other")) {
      reasons.push("Only low-trust sources (blogs, videos, etc.)");
    } else {
      reasons.push("Supported only by inference or non-verifiable sources");
    }
  }

  // Adjustment 1: estimate cap (unless an official source verifiably states the number).
  if (claim.claimType === "estimate" && level === "high" && verifiedOfficialFresh.length === 0) {
    level = "medium";
    reasons.push("Estimate capped at Medium (not stated by an official source)");
  } else if (claim.claimType === "estimate" && level === "high") {
    reasons.push("Stated target from an official source (estimate; wording should say the provider states it)");
  } else if (claim.claimType === "estimate" && level === "medium") {
    reasons.push("Estimate: cannot exceed Medium without an official statement");
  }

  // Adjustment 2: conflict drops one level (nothing to drop when no evidence supports the claim).
  if (conflict && supports.length === 0) {
    reasons.push("Conflict: only contradicting evidence");
  } else if (conflict) {
    level = dropLevel(level);
    reasons.push(
      officialContra.length > 0
        ? "Conflict: an official source contradicts this claim"
        : "Conflict: multiple independent community sources contradict this claim",
    );
  } else if (supports.length > 0) {
    reasons.push("No conflicting sources");
  }

  return { confidence: level, reasons, conflict };
}
