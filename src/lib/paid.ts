// "Paid requirements" gate (pure). A cost claim is kept only if some evidence is
// (a) official-tier (the app's own domain or docs/developer site, never "other"/third-party), AND
// (b) about a fee a DEVELOPER must pay to get OAuth/API access or approval, not end-user pricing.
import type { TClaim } from "./schema";

type Ev = TClaim["evidence"][number];

const FEE_CUE = /\$\s?\d|€|£|\busd\b|\bfees?\b|\bcosts?\b|\bpric(?:e|es|ing)\b|\bcharges?d?\b|\bpaid\b|\bpay\b|\bper (?:year|month)\b|\bannual/i;
// (a) assessment / review / audit programs (need a fee cue)
const ASSESSMENT = /security (?:assessment|review|audit)|\bcassa\b|penetration test|third[- ]party (?:assessment|audit)/i;
// (b) a paid plan required for API/OAuth access
const PAID_PLAN = /\b(?:paid|premium|enterprise|business|pro|plus|team|growth|scale|advanced)\s+(?:plan|tier|subscription|account|license)/i;
const API_CUE = /\b(?:api|oauth|developer|integrations?)\b/i;
const REQ_CUE = /\b(?:require[sd]?|only|must|need(?:s|ed)?|available (?:on|with|to)|not available|not included|restricted to)\b/i;
// (c) marketplace / listing / partner program fees
const PROGRAM = /marketplace|app store|app directory|listing|partner program|developer program|publisher|\bisv\b/i;

/** True when the quote states a fee a developer must pay for OAuth/API access or approval. */
export function isDeveloperAccessFee(quote: string): boolean {
  const q = quote ?? "";
  if (!q.trim()) return false;
  const assessment = ASSESSMENT.test(q) && FEE_CUE.test(q);
  const paidPlan = PAID_PLAN.test(q) && API_CUE.test(q) && REQ_CUE.test(q);
  const program = PROGRAM.test(q) && FEE_CUE.test(q) && /\bfees?\b|\bcosts?\b|\$\s?\d|\bpaid\b|\bcharges?\b/i.test(q);
  return assessment || paidPlan || program;
}

/** Evidence that may back a paid-requirement claim. */
export function isPaidRequirementEvidence(e: Ev): boolean {
  return e.stance === "supports" && e.sourceTier === "official" && e.quoteVerified && !!e.quote && isDeveloperAccessFee(e.quote);
}

export function isPaidRequirementClaim(c: Pick<TClaim, "section" | "evidence">): boolean {
  return c.section === "cost" && c.evidence.some(isPaidRequirementEvidence);
}
