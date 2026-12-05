import type { TClaim } from "@/lib/schema";
import { AlertTriangle, BadgeCheck, ChevronRight } from "lucide-react";
import { ConfidencePill, SourceChip, TestedBadge, lowest, type Conf } from "./ui";

export type ClaimMap = Record<string, TClaim>;

const testedDate = (c: TClaim) => c.evidence.find((e) => e.sourceDate)?.sourceDate ?? null;

export function ClaimDetail({ claim }: { claim: TClaim }) {
  return (
    <div className="rounded-md border border-border bg-background p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <ConfidencePill level={claim.confidence} />
        {claim.tested && <TestedBadge date={testedDate(claim)} />}
        {claim.conflict && <span className="text-xs font-medium" style={{ color: "var(--low-fg)" }}>Conflict</span>}
        <span className="text-xs text-muted-foreground">{claim.claimType === "estimate" ? "Estimate" : "Fact"}</span>
      </div>
      <p className="mt-1">{claim.statement}</p>
      {claim.confidenceReasons.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">{claim.confidenceReasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
      )}
      {claim.evidence.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">No evidence.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {claim.evidence.map((e, i) => (
            <li key={i} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <SourceChip url={e.sourceUrl} tier={e.sourceTier} />
                {e.stance === "contradicts" && <span className="text-xs font-medium" style={{ color: "var(--low-fg)" }}>Contradicts</span>}
                {e.quote && (e.quoteVerified
                  ? <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: "var(--high-fg)" }} title="Quote found verbatim in the fetched source"><BadgeCheck className="size-3.5" aria-hidden />Verified</span>
                  : <span className="text-xs text-muted-foreground">Unverified</span>)}
                {e.sourceDate && <span className="text-xs text-muted-foreground">{e.sourceDate}</span>}
              </div>
              {e.quote && <blockquote className="border-l-2 border-border pl-3 text-xs italic text-muted-foreground">“{e.quote}”</blockquote>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Confidence pill + expandable evidence for the claims backing a guide line.
export function ClaimRefs({ keys, claims }: { keys: string[]; claims: ClaimMap }) {
  const found = keys.map((k) => claims[k]).filter(Boolean);
  if (!found.length) return <span className="text-xs text-muted-foreground">Advice</span>;
  const level = lowest(found.map((c) => c.confidence as Conf));
  return (
    <details className="group inline-block max-w-full align-top">
      <summary className="inline-flex flex-wrap items-center gap-1.5 max-sm:min-h-11">
        <ConfidencePill level={level} />
        {found.some((c) => c.conflict) && <AlertTriangle className="size-3.5" aria-label="Conflict" style={{ color: "var(--low-fg)" }} />}
        {found.some((c) => c.tested) && <TestedBadge date={testedDate(found.find((c) => c.tested)!)} />}
        <span className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground">
          {found.length} claim{found.length > 1 ? "s" : ""}<ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />
        </span>
      </summary>
      <div className="mt-2 w-full min-w-0 space-y-2 sm:min-w-[28rem]">
        {found.map((c) => <ClaimDetail key={c.key} claim={c} />)}
      </div>
    </details>
  );
}
