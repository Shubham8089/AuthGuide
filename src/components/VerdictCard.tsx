import Link from "next/link";
import type { TGuide } from "@/lib/schema";
import { ClaimRefs, type ClaimMap } from "./ClaimRefs";
import { Card, ConfidencePill, DifficultyPill } from "./ui";

type Breakdown = { high?: number; medium?: number; low?: number; unknown?: number; reason?: string };

function breakdownLine(b: Breakdown | undefined): string | null {
  if (!b || typeof b !== "object") return null;
  const parts = ([["High", b.high], ["Medium", b.medium], ["Low", b.low], ["Unknown", b.unknown]] as [string, number | undefined][])
    .filter(([, n]) => typeof n === "number" && n > 0).map(([l, n]) => `${n} ${l}`);
  if (!parts.length && !b.reason) return null;
  return parts.join(" · ") + (b.reason ? `${parts.length ? ". " : ""}${b.reason}` : "");
}

export function VerdictCard({ v, claims }: { v: TGuide["verdict"]; claims: ClaimMap }) {
  const line = breakdownLine((v as { confidenceBreakdown?: Breakdown }).confidenceBreakdown);
  const stats: [string, string][] = [["Build", v.buildEffort], ["Approval", v.approvalWait], ["Cost", v.costSummary]];
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <DifficultyPill d={v.difficulty} />
        <ConfidencePill level={v.confidence} prefix="Confidence:" />
      </div>
      {line && <p className="mt-2 text-xs text-muted">{line} · <Link href="/method" className="underline">How rated</Link></p>}
      <h2 className="mt-2 text-xl font-semibold tracking-tight">{v.headline}</h2>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {stats.map(([k, val]) => (
          <div key={k}><dt className="text-xs uppercase tracking-wide text-muted">{k}</dt><dd className="text-sm font-medium">{val}</dd></div>
        ))}
      </dl>
      <p className="mt-4 text-sm"><span className="font-medium">Do this: </span>{v.recommendation}</p>
      <div className="mt-3"><ClaimRefs keys={v.claimKeys} claims={claims} /></div>
    </Card>
  );
}
