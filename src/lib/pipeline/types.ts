// Shared types for the research pipeline. Dependencies on Agent A's modules are injected (Deps)
// so every step can be unit-tested with fakes; defaultDeps() lazily loads the real modules.
import { z } from "zod";
import { ClaimSection, ClaimType } from "../schema";
import type { TClaim, TFactBase, TGuide } from "../schema";
import type { AuthHint, AuthSignals } from "./website";

type Confidence = TClaim["confidence"];
type SourceTier = TClaim["evidence"][number]["sourceTier"];

// ---- Intake (specs §11). Mirrors the schema in the spec; kept here because schema.ts is not ours. ----
export const IntakeQuestion = z.object({
  id: z.string(),
  question: z.string(),
  type: z.enum(["single", "multi"]),
  options: z.array(z.object({ value: z.string(), label: z.string(), description: z.string().optional() })),
  why: z.string(),
});
export const IntakeAnswers = z.record(z.string(), z.union([z.string(), z.array(z.string())]));
export type TIntakeQuestion = z.infer<typeof IntakeQuestion>;
export type TIntakeAnswers = z.infer<typeof IntakeAnswers>;

// ---- Extractor output ----
export const CandidateClaim = z.object({
  key: z.string(),
  section: ClaimSection,
  statement: z.string(),
  claimType: ClaimType,
  quote: z.string().nullable(),
  stance: z.enum(["supports", "contradicts"]).default("supports"),
});
export const ExtractOutput = z.object({ claims: z.array(CandidateClaim) });
export type TCandidateClaim = z.infer<typeof CandidateClaim>;

// ---- Domain objects ----
export interface AppInfo {
  id: string;
  slug: string;
  name: string;
  website: string | null;
  docsRoot: string | null;
  category: string | null;
  summary: string;
  /** Registrable domains (or hosts) that count as official sources, e.g. ["developers.google.com"]. */
  officialDomains: string[];
  /** Provider-run community host, e.g. "community.atlassian.com". */
  communityDomain: string | null;
  /** True when the user supplied the website (no LLM guessing; discover from that domain). */
  userWebsite?: boolean;
  authSignals?: AuthSignals;
  authHint?: AuthHint;
}

export interface FetchedSource {
  url: string; // the URL we requested; evidence must reference exactly this
  title: string | null;
  tier: SourceTier;
  site: string;
  publishedAt: string | null;
  contentMd: string;
  status: number;
}

export interface ExtractedClaim {
  claim: TCandidateClaim;
  source: FetchedSource;
  /** First-party observation by an AuthGuide probe (see lib/probes.ts). */
  tested?: boolean;
}

// ---- Injected dependencies ----
export interface LlmCall {
  model: "extract" | "synth";
  system: string;
  user: string;
  schema: z.ZodType<unknown>;
  maxTokens: number;
  /** Total wall-clock cap for the call (incl. its internal retry). */
  timeoutMs?: number;
  jobId?: string;
}
export type CallJSON = <T>(opts: Omit<LlmCall, "schema"> & { schema: z.ZodType<T> }) => Promise<{ data: T; costUsd: number }>;
export type BraveSearch = (q: string, count?: number) => Promise<{ title: string; url: string; description: string; age?: string }[]>;
export type SafeFetch = (url: string) => Promise<{
  url: string; status: number; contentMd: string; title: string | null; publishedAt: string | null;
}>;
/** Optional probe transport (SSRF-guarded GET, manual redirects). Absent in unit tests -> probes are skipped. */
export type Probe = (url: string) => Promise<{ status: number; headers: Record<string, string>; body: string }>;
export type VerifyQuote = (quote: string, sourceText: string) => boolean;
export type ScoreClaim = (claim: Omit<TClaim, "confidence" | "confidenceReasons">) => {
  confidence: Confidence; reasons: string[]; conflict: boolean;
};

/** Row-ish shape of `apps` as returned by db.getAppBySlug (snake_case columns, jsonb parsed). */
export interface AppRecord {
  id: string;
  slug: string;
  name: string;
  website?: string | null;
  docs_root?: string | null;
  category?: string | null;
  summary?: string | null;
  status: string;
  fact_base?: TFactBase | null;
  default_guide?: TGuide | null;
  followup_questions?: TIntakeQuestion[] | null;
  last_researched_at?: string | null;
}

/** Matches db.SourceInput (camelCase). */
export interface SourceRow {
  url: string; title: string | null; tier: SourceTier; site: string;
  publishedAt: string | null; contentMd: string; httpStatus: number;
}

export interface Store {
  getAppBySlug(slug: string): Promise<AppRecord | null>;
  upsertApp(patch: Record<string, unknown> & { slug: string }): Promise<{ id: string; slug: string }>;
  insertSources(appId: string, rows: SourceRow[]): Promise<void>;
  replaceClaims(appId: string, claims: TClaim[]): Promise<void>;
  addJobEvent(jobId: string, step: string, message: string, data?: unknown): Promise<void>;
  updateJob(jobId: string, patch: Record<string, unknown>): Promise<void>;
  /** Optional (on-demand drafts): load / replace a saved tailored guide row. */
  getGuide?(id: string): Promise<{ id: string; app_id: string; guide: TGuide } | null>;
  updateGuide?(id: string, guide: TGuide): Promise<void>;
}

export interface Deps {
  callJSON: CallJSON;
  braveSearch: BraveSearch;
  safeFetch: SafeFetch;
  verifyQuote: VerifyQuote;
  probe?: Probe;
  scoreClaim: ScoreClaim;
  store: Store;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

export type Step = "resolve" | "discover" | "fetch" | "extract" | "community" | "synthesize" | "verify" | "done" | "error";
