import { z } from "zod";

export const Confidence = z.enum(["high", "medium", "low", "unknown"]);
export const SourceTier = z.enum(["official", "provider_community", "dev_community", "other"]);
export const ClaimType  = z.enum(["hard_fact", "estimate"]);
export const Difficulty = z.enum(["easy", "medium", "hard", "very_hard", "unknown"]);

export const ClaimSection = z.enum([
  "auth_methods",      // OAuth 2.0? API keys? service accounts? PKCE?
  "registration",      // where/how to create the OAuth app
  "scopes",            // scope names, tiers (sensitive/restricted), minimum sets
  "review",            // is review required, when, by whom, what is checked
  "timeline",          // approval time, build time
  "cost",              // fees, paid plans, assessments
  "limits",            // install caps, test-user caps, rate limits, token expiry
  "requirements",      // privacy policy, domain, video, logos, security assessment
  "gotchas",           // nuances that commonly bite
  "alternatives",      // API key, private mode, managed OAuth, narrower scopes, sandbox
  "rejections",        // known rejection reasons + fixes
]);

export const Evidence = z.object({
  sourceUrl: z.string().url(),
  sourceTier: SourceTier,
  quote: z.string().max(600).nullable(),  // exact text from source; null if inferred
  quoteVerified: z.boolean(),             // set by programmatic check (§12 step 7), never by the LLM
  stance: z.enum(["supports", "contradicts"]),
  sourceDate: z.string().nullable(),      // ISO date if known
});

export const Claim = z.object({
  key: z.string(),                        // stable, e.g. "limits.unpublished_install_cap"
  section: ClaimSection,
  statement: z.string(),
  claimType: ClaimType,
  confidence: Confidence,                 // computed by lib/confidence.ts, NOT by the LLM
  confidenceReasons: z.array(z.string()),
  evidence: z.array(Evidence),
  conflict: z.boolean(),
  tested: z.boolean().default(false),
});

export const FactBase = z.object({
  app: z.object({
    slug: z.string(), name: z.string(), website: z.string().nullable(),
    docsRoot: z.string().nullable(), category: z.string().nullable(), summary: z.string(),
  }),
  authMethods: z.array(z.enum(["oauth2", "api_key", "personal_token", "service_account", "basic", "other"])),
  claims: z.array(Claim),
  sourcesUsed: z.array(z.object({ url: z.string(), title: z.string().nullable(), tier: SourceTier })),
  notFound: z.array(z.string()),          // questions we looked for and could not answer
  researchedAt: z.string(),
});

export const Step = z.object({
  order: z.number().int(),
  title: z.string(),                      // "Create the app in the developer console"
  detail: z.string(),                     // markdown allowed
  owner: z.enum(["developer", "agent", "provider", "both"]),
  effort: z.string(),                     // "15 min", "1–2 days"
  waitTime: z.string().nullable(),        // provider-side wait, e.g. "up to 1 week"
  claimKeys: z.array(z.string()),         // which claims back this step
});

export const Alternative = z.object({
  kind: z.enum(["api_key", "personal_token", "service_account", "private_or_unpublished",
                "managed_oauth", "narrower_scopes", "sandbox_or_test_mode", "other"]),
  title: z.string(),
  whenItFits: z.string(),
  tradeoffs: z.array(z.string()),         // what you lose
  setupTime: z.string(),
  confidence: Confidence,
  claimKeys: z.array(z.string()),
});

export const AgentHelp = z.object({
  agentCanDo: z.array(z.object({ task: z.string(), artifactId: z.string().nullable() })),
  youMustDo: z.array(z.string()),
});

export const Artifact = z.object({        // drafted materials (§14)
  id: z.string(),                          // "scope_justification", "precheck", …
  title: z.string(),
  contentMd: z.string(),
});

// freeSignup is legacy (old guides only); new guides use selfServeSignup + freeTier.
export const QUICK_FACT_KEYS = ["selfServeSignup", "freeTier", "sandbox", "oauth", "apiKey", "reviewRequired"] as const;
export const QuickFactDraft = z.object({
  answer: z.enum(["yes", "no", "unknown"]),
  note: z.string(),                        // <=10 words
  claimKeys: z.array(z.string()),
});
export const QuickFact = QuickFactDraft.extend({
  confidence: Confidence.optional(),       // computed in code from cited claims, NEVER by the LLM
});
const quickFactsShape = <T extends z.ZodTypeAny>(f: T) => z.object({
  selfServeSignup: f.optional(), freeTier: f.optional(), freeSignup: f.optional(),  // old guides lack the first two
  sandbox: f, oauth: f, apiKey: f, reviewRequired: f,
});
export const QuickFacts = quickFactsShape(QuickFact);
export const QuickFactsDraft = quickFactsShape(QuickFactDraft);

export const Guide = z.object({
  appSlug: z.string(),
  intake: z.any().nullable(),              // IntakeAnswers or null for default guide
  verdict: z.object({
    difficulty: Difficulty,
    headline: z.string(),                  // "Easy — no review needed for ≤25 workspaces"
    buildEffort: z.string(),               // "1–3 days"
    approvalWait: z.string(),              // "None" | "up to 1 week" | "4–8+ weeks" | "Unknown"
    costSummary: z.string().optional(),    // legacy: old guides only; the UI shows "Paid requirements" from cost claims instead
    recommendation: z.string(),            // one clear call, e.g. "Use OAuth unpublished now; publish before customer #25"
    confidence: Confidence,                // guideConfidence() over all claims the guide cites (code-computed)
    confidenceBreakdown: z.object({        // optional: older guides lack it
      high: z.number(), medium: z.number(), low: z.number(), unknown: z.number(),
      reason: z.string(),                  // <=12 words, e.g. "53 of 64 High; 2 estimates capped Medium"
    }).optional(),
    claimKeys: z.array(z.string()),
  }),
  quickFacts: QuickFacts.optional(),       // optional: older guides lack it
  whatChangesThis: z.array(z.string()),    // "If you go public, review applies (+~1 week)"
  steps: z.array(Step),
  scopes: z.object({
    recommended: z.array(z.object({ name: z.string(), why: z.string(), tier: z.string().nullable() })),
    avoid: z.array(z.object({ name: z.string(), why: z.string() })),
    claimKeys: z.array(z.string()),
  }),
  requirements: z.array(z.object({ item: z.string(), claimKeys: z.array(z.string()) })),
  blockers: z.array(z.object({ blocker: z.string(), howToHandle: z.string(), claimKeys: z.array(z.string()) })),
  alternatives: z.array(Alternative),
  agentHelp: AgentHelp,
  artifacts: z.array(Artifact),
  unknowns: z.array(z.string()),           // explicit list of what we could not verify
  generatedAt: z.string(),
});

export type TGuide = z.infer<typeof Guide>;
export type TFactBase = z.infer<typeof FactBase>;
export type TQuickFacts = z.infer<typeof QuickFacts>;
export type TClaim = z.infer<typeof Claim>;
