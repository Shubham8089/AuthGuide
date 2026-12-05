// Step 4 (and reused by step 5): one Haiku call per page -> candidate claims with verbatim quotes.
import { EXTRACT_SYSTEM, extractUser } from "./prompts";
import type { RunContext } from "./context";
import { BudgetExceeded } from "./budget";
import { ExtractOutput } from "./types";
import type { AppInfo, ExtractedClaim, FetchedSource } from "./types";
import { pool, shortUrl } from "./util";

export async function extractFromSources(ctx: RunContext, app: AppInfo, sources: FetchedSource[]): Promise<{ claims: ExtractedClaim[]; skipped: string[] }> {
  const skipped: string[] = [];
  const per = await pool(sources, 4, async (source): Promise<ExtractedClaim[]> => {
    try {
      const out = await ctx.llm({
        model: "extract", system: EXTRACT_SYSTEM, schema: ExtractOutput, maxTokens: 4000,
        user: extractUser(app, source.url, source.tier, source.contentMd),
      });
      return out.claims.slice(0, 15).map((claim) => ({ claim, source }));
    } catch (e) {
      skipped.push(source.url);
      if (!(e instanceof BudgetExceeded)) await ctx.emit("extract", `Could not extract from ${shortUrl(source.url)} (${e instanceof Error ? e.message.slice(0, 120) : "error"})`);
      return [];
    }
  });
  return { claims: per.flat(), skipped };
}
