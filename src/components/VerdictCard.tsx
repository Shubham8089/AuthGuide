import Link from "next/link";
import type { TGuide } from "@/lib/schema";
import { ClaimRefs, type ClaimMap } from "./ClaimRefs";
import { PaidRequirements } from "./PaidRequirements";
import { plain } from "@/lib/site";
import { Card, ConfidencePill, DifficultyPill } from "./ui";

type Breakdown = { high?: number; medium?: number; low?: number; unknown?: number; reason?: string };

function breakdownLine(b: Breakdown | undefined): string | null {
  return b && typeof b === "object" && b.reason ? b.reason : null;
}

export function VerdictCard({ v, claims }: { v: TGuide["verdict"]; claims: ClaimMap }) {
  const line = breakdownLine((v as { confidenceBreakdown?: Breakdown }).confidenceBreakdown);
  const stats: [string, string][] = [["Build", v.buildEffort], ["Approval", v.approvalWait]];
  return (
    <>
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <DifficultyPill d={v.difficulty} />
        <ConfidencePill level={v.confidence} prefix="Confidence:" />
      </div>
      {line && <p className="mt-2 text-xs text-muted-foreground">{line} · <Link href="/method" className="inline-block underline underline-offset-2 hover:text-foreground max-sm:-my-3 max-sm:py-3">How rated</Link></p>}
      <h2 className="mt-3 text-xl font-semibold tracking-tight">{plain(v.headline)}</h2>
      <dl className="mt-5 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
        {stats.map(([k, val]) => (
          <div key={k}><dt className="text-xs uppercase tracking-wide text-muted-foreground">{k}</dt><dd className="text-sm font-medium">{val}</dd></div>
        ))}
      </dl>
      <p className="mt-4 rounded-md bg-muted px-3 py-2.5 text-sm"><span className="font-medium">Do this: </span>{plain(v.recommendation)}</p>
      <div className="mt-3"><ClaimRefs keys={v.claimKeys} claims={claims} /></div>
    </Card>
    <PaidRequirements claims={claims} />
    </>
  );
}
