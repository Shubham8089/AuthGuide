// Deterministic sign-up / sandbox / free-tier detection over fetched OFFICIAL pages.
// Each hit becomes a candidate claim whose quote is an exact span of the page (verified with verifyQuote).
import type { ExtractedClaim, FetchedSource, VerifyQuote } from "./types";

export const DETECT_KEYS = {
  sandbox: "quickfacts.sandbox",
  signup: "quickfacts.signup",
  freeTier: "quickfacts.free_tier",
  /** Vague mentions: never turn into Yes (util.ts shows "Mentioned only; unclear"). */
  sandboxWeak: "quickfacts.sandbox_weak",
  signupWeak: "quickfacts.signup_weak",
} as const;

interface Rule {
  key: string; section: "registration" | "alternatives"; statement: string; re: RegExp;
  /** Strong hit test; absent = every match is strong. */
  strong?: (match: string, quote: string) => boolean;
  weakKey?: string; weakStatement?: string;
}

const DEV_CONTEXT = /\b(?:developers?|api|apis|oauth|sdk|integrations?|apps?|client|tokens?)\b/i;
const GATED = /\b(?:contact (?:our )?sales|talk to sales|request access|apply for access|waitlist|by invitation|invite[- ]only)\b/i;

// QA / UAT are case-sensitive to avoid prose noise.
const RULES: Rule[] = [
  {
    key: DETECT_KEYS.sandbox, section: "alternatives", statement: "Official page mentions a sandbox or test environment.",
    re: /\b(?:developer sandbox|sandbox|staging|test mode|test environment|test workspace|playground)\b|\b(?:QA|UAT)\b/i,
    // "sandbox" is specific enough; the rest must be tied to developers/API/OAuth. "staging" is never strong.
    strong: (m, q) => /^(?:developer sandbox|sandbox)$/i.test(m) || (!/^staging$/i.test(m) && DEV_CONTEXT.test(q)),
    weakKey: DETECT_KEYS.sandboxWeak, weakStatement: "Official page vaguely mentions a test or staging environment.",
  },
  {
    key: DETECT_KEYS.signup, section: "registration", statement: "Official page offers self-serve sign-up.",
    re: /\b(?:sign[- ]?up|create (?:an |your |a )?account|register(?: for)?(?: an| your| a)?(?: account| app| application)?|create (?:an? |your )?(?:app|application|project) in (?:the |our |your )?(?:developer )?console|developer console)\b/i,
    strong: (m, q) => !GATED.test(q) && /^(?:sign|create)/i.test(m) || /^register (?:for )?(?:an |your |a )?(?:account|app|application)$/i.test(m) && !GATED.test(q),
    weakKey: DETECT_KEYS.signupWeak, weakStatement: "Official page vaguely mentions registration or a developer console.",
  },
  {
    key: DETECT_KEYS.freeTier, section: "registration", statement: "Official page mentions a free plan or trial.",
    re: /\b(?:start free|free plan|free trial|free tier|free forever|forever free)\b/i,
  },
];

const NEGATION = /\b(?:no|not|without|never|cannot|can't|isn't|doesn't|don't|unavailable)\b[^.\n]{0,40}$/i;
const MAX_QUOTE = 280;
const MAX_PER_KEY = 3;

/** All non-negated hits (QA/UAT only when literally upper case), in page order. */
function findHits(text: string, re: RegExp): { index: number; match: string }[] {
  const out: { index: number; match: string }[] = [];
  for (const m of text.matchAll(new RegExp(re.source, "gi"))) {
    const w = m[0];
    if (/^(qa|uat)$/i.test(w) && w !== w.toUpperCase()) continue;
    const before = text.slice(Math.max(0, m.index! - 50), m.index!);
    if (NEGATION.test(before)) continue;
    out.push({ index: m.index!, match: w });
  }
  return out;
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
    let strongFound = false;
    for (const weak of rule.strong ? [false, true] : [false]) {
      const hits: { source: FetchedSource; quote: string }[] = [];
      for (const source of sources) {
        if (source.tier !== "official" || !source.contentMd) continue;
        let found: string | null = null;
        for (const h of findHits(source.contentMd, rule.re)) {
          const quote = quoteAround(source.contentMd, h.index);
          if (!quote || !verifyQuote(quote, source.contentMd)) continue;
          const isStrong = rule.strong ? rule.strong(h.match, quote) : true;
          if (isStrong === !weak) { found = quote; break; }
        }
        if (found) hits.push({ source, quote: found });
      }
      if (!weak && hits.length) strongFound = true;
      if (weak && (strongFound || hits.length === 0 || !rule.weakKey)) continue;
      // Prefer quotes with real context over bare nav links.
      hits.sort((a, b) => Number(words(b.quote) >= 4) - Number(words(a.quote) >= 4));
      for (const { source, quote } of hits.slice(0, MAX_PER_KEY)) {
        out.push({
          claim: { key: weak ? rule.weakKey! : rule.key, section: rule.section, statement: weak ? rule.weakStatement! : rule.statement, claimType: "hard_fact", quote, stance: "supports" },
          source,
        });
      }
    }
  }
  return out;
}
