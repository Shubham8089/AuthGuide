import type { TClaim } from "@/lib/schema";
import { ConfidencePill, SourceChip, TestedBadge, lowest, type Conf } from "./ui";

export type ClaimMap = Record<string, TClaim>;

const testedDate = (c: TClaim) => c.evidence.find((e) => e.sourceDate)?.sourceDate ?? null;

export function ClaimDetail({ claim }: { claim: TClaim }) {
  return (
    <div className="rounded border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <ConfidencePill level={claim.confidence} />
        {claim.tested && <TestedBadge date={testedDate(claim)} />}
        {claim.conflict && <span className="text-xs font-medium" style={{ color: "var(--low-fg)" }}>Conflict</span>}
        <span className="text-xs text-muted">{claim.claimType === "estimate" ? "Estimate" : "Fact"}</span>
      </div>
      <p className="mt-1">{claim.statement}</p>
      {claim.confidenceReasons.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-xs text-muted">{claim.confidenceReasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
      )}
      {claim.evidence.length === 0 ? (
        <p className="mt-2 text-xs text-muted">No evidence.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {claim.evidence.map((e, i) => (
            <li key={i} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <SourceChip url={e.sourceUrl} tier={e.sourceTier} />
                {e.stance === "contradicts" && <span className="text-xs font-medium" style={{ color: "var(--low-fg)" }}>Contradicts</span>}
                {e.quote && (e.quoteVerified
                  ? <span className="text-xs font-medium" style={{ color: "var(--high-fg)" }} title="Quote found verbatim in the fetched source">✓ Verified</span>
                  : <span className="text-xs text-muted">Unverified</span>)}
                {e.sourceDate && <span className="text-xs text-muted">{e.sourceDate}</span>}
              </div>
              {e.quote && <blockquote className="border-l-2 border-border pl-3 text-xs italic text-muted">“{e.quote}”</blockquote>}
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
  if (!found.length) return <span className="text-xs text-muted">Advice</span>;
  const level = lowest(found.map((c) => c.confidence as Conf));
  return (
    <details className="group inline-block max-w-full align-top">
      <summary className="inline-flex items-center gap-1.5">
        <ConfidencePill level={level} />
        {found.some((c) => c.conflict) && <span title="Conflict" style={{ color: "var(--low-fg)" }}>⚠</span>}
        {found.some((c) => c.tested) && <TestedBadge date={testedDate(found.find((c) => c.tested)!)} />}
        <span className="text-xs text-muted underline decoration-dotted group-open:no-underline">
          {found.length} claim{found.length > 1 ? "s" : ""}
        </span>
      </summary>
      <div className="mt-2 w-full min-w-0 space-y-2 sm:min-w-[28rem]">
        {found.map((c) => <ClaimDetail key={c.key} claim={c} />)}
      </div>
    </details>
  );
}
