// Deterministic sign-up / sandbox / free-tier detection over fetched OFFICIAL pages.
// Each hit becomes a candidate claim whose quote is an exact span of the page (verified with verifyQuote).
import type { ExtractedClaim, FetchedSource, VerifyQuote } from "./types";

export const DETECT_KEYS = {
  sandbox: "quickfacts.sandbox",
  signup: "quickfacts.signup",
  freeTier: "quickfacts.free_tier",
} as const;

interface Rule { key: string; section: "registration" | "alternatives"; statement: string; re: RegExp }

// QA / UAT are case-sensitive to avoid prose noise.
const RULES: Rule[] = [
  {
    key: DETECT_KEYS.sandbox, section: "alternatives", statement: "Official page mentions a sandbox or test environment.",
    re: /\b(?:developer sandbox|sandbox|staging|test mode|test environment|test workspace|playground)\b|\b(?:QA|UAT)\b/i,
  },
  {
    key: DETECT_KEYS.signup, section: "registration", statement: "Official page offers self-serve sign-up.",
    re: /\b(?:sign[- ]?up|get started|start free|create (?:an |your )?account|register)\b/i,
  },
  {
    key: DETECT_KEYS.freeTier, section: "registration", statement: "Official page mentions a free plan or trial.",
    re: /\b(?:start free|free plan|free trial|free tier|free forever|forever free)\b/i,
  },
];

const NEGATION = /\b(?:no|not|without|never|cannot|can't|isn't|doesn't|don't|unavailable)\b[^.\n]{0,40}$/i;
const MAX_QUOTE = 280;
const MAX_PER_KEY = 3;

/** Case-sensitive handling for QA/UAT: only keep the match if it is literally upper case. */
function findHit(text: string, re: RegExp): { index: number; length: number } | null {
  const g = new RegExp(re.source, "gi");
  for (const m of text.matchAll(g)) {
    const w = m[0];
    if (/^(qa|uat)$/i.test(w) && w !== w.toUpperCase()) continue;
    const before = text.slice(Math.max(0, m.index! - 50), m.index!);
    if (NEGATION.test(before)) continue;
    return { index: m.index!, length: w.length };
  }
  return null;
}

/** The line around a hit, clipped to a window; an exact substring of `text`. */
function quoteAround(text: string, index: number): string {
  const ls = text.lastIndexOf("\n", index) + 1;
  let le = text.indexOf("\n", index);
  if (le === -1) le = text.length;
  let start = ls, end = le;
  if (end - start > MAX_QUOTE) {
    start = Math.max(ls, index - Math.floor(MAX_QUOTE / 2));
    end = Math.min(le, start + MAX_QUOTE);
  }
  return text.slice(start, end).trim();
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function detectQuickFactClaims(sources: FetchedSource[], verifyQuote: VerifyQuote): ExtractedClaim[] {
  const out: ExtractedClaim[] = [];
  for (const rule of RULES) {
    const hits: { source: FetchedSource; quote: string }[] = [];
    for (const source of sources) {
      if (source.tier !== "official" || !source.contentMd) continue;
      const hit = findHit(source.contentMd, rule.re);
      if (!hit) continue;
      const quote = quoteAround(source.contentMd, hit.index);
      if (!quote || !verifyQuote(quote, source.contentMd)) continue;
      hits.push({ source, quote });
    }
    // Prefer quotes with real context over bare nav links.
    hits.sort((a, b) => Number(words(b.quote) >= 4) - Number(words(a.quote) >= 4));
    for (const { source, quote } of hits.slice(0, MAX_PER_KEY)) {
      out.push({
        claim: { key: rule.key, section: rule.section, statement: rule.statement, claimType: "hard_fact", quote, stance: "supports" },
        source,
      });
    }
  }
  return out;
}
