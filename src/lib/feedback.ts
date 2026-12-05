// "Did this work?" feedback: shared types and the trust rule. Pure; never touches claim confidence or scoreClaim.
export type Answer = "yes" | "somewhat" | "no";
export interface Counts { yes: number; somewhat: number; no: number }
export type Flag = "community-confirmed" | "needs-recheck" | null;
export interface FeedbackRow { answer: Answer; sessionId: string }

export const MIN_SHOWN = 3;
export const NOTE_MAX = 140;

export const emptyCounts = (): Counts => ({ yes: 0, somewhat: 0, no: 0 });
export const total = (c: Counts) => c.yes + c.somewhat + c.no;

/** One vote per session (last wins), then count. */
export function tally(rows: FeedbackRow[]): Counts {
  const bySession = new Map<string, Answer>();
  for (const r of rows) bySession.set(r.sessionId, r.answer);
  const c = emptyCounts();
  for (const a of bySession.values()) c[a]++;
  return c;
}

/**
 * Trust rule. Counts must come from distinct sessions (use tally).
 * Confirmed: >=3 yes and yes share >=75%. Re-check: >=3 no and no share >=50%.
 * Confirmed wins only if re-check does not apply (they cannot both hold: 75% + 50% > 100%).
 */
export function communityFlag(c: Counts): Flag {
  const t = total(c);
  if (t === 0) return null;
  if (c.yes >= 3 && c.yes / t >= 0.75) return "community-confirmed";
  if (c.no >= 3 && c.no / t >= 0.5) return "needs-recheck";
  return null;
}

export const flagLabel = (f: Flag): string | null =>
  f === "community-confirmed" ? "Confirmed by devs" : f === "needs-recheck" ? "Reported broken" : null;

export function summaryText(c: Counts): string | null {
  const t = total(c);
  return t >= MIN_SHOWN ? `${c.yes} of ${t} said it worked` : null;
}

export interface Bucket extends Counts { flag: Flag }
export interface FeedbackAggregate {
  overall: Bucket;
  steps: Record<string, Bucket>;
  claims: Record<string, Bucket>;
}
export interface DbFeedbackRow { answer: Answer; session_id: string; step_order: number | null; claim_key: string | null }

const bucket = (rows: FeedbackRow[]): Bucket => {
  const c = tally(rows);
  return { ...c, flag: communityFlag(c) };
};

export function aggregate(rows: DbFeedbackRow[]): FeedbackAggregate {
  const overall: FeedbackRow[] = [];
  const steps = new Map<string, FeedbackRow[]>();
  const claims = new Map<string, FeedbackRow[]>();
  for (const r of rows) {
    const fr = { answer: r.answer, sessionId: r.session_id };
    const push = (m: Map<string, FeedbackRow[]>, k: string) => (m.get(k)?.push(fr) ?? m.set(k, [fr]));
    if (r.claim_key) push(claims, r.claim_key);
    else if (r.step_order != null) push(steps, String(r.step_order));
    else overall.push(fr);
  }
  const out = (m: Map<string, FeedbackRow[]>) => Object.fromEntries([...m].map(([k, v]) => [k, bucket(v)]));
  return { overall: bucket(overall), steps: out(steps), claims: out(claims) };
}
