import type { TGuide } from "@/lib/schema";
import { ClaimRefs, type ClaimMap } from "./ClaimRefs";
import { Card, ConfidencePill, DifficultyPill } from "./ui";

export function VerdictCard({ v, claims }: { v: TGuide["verdict"]; claims: ClaimMap }) {
  const stats: [string, string][] = [["Build effort", v.buildEffort], ["Approval wait", v.approvalWait], ["Cost", v.costSummary]];
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <DifficultyPill d={v.difficulty} />
        <ConfidencePill level={v.confidence} prefix="Confidence:" />
      </div>
      <h2 className="mt-2 text-xl font-semibold tracking-tight">{v.headline}</h2>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {stats.map(([k, val]) => (
          <div key={k}><dt className="text-xs uppercase tracking-wide text-muted">{k}</dt><dd className="text-sm font-medium">{val}</dd></div>
        ))}
      </dl>
      <p className="mt-4 text-sm"><span className="font-medium">Recommendation: </span>{v.recommendation}</p>
      <div className="mt-3"><ClaimRefs keys={v.claimKeys} claims={claims} /></div>
    </Card>
  );
}
