import { CircleDollarSign } from "lucide-react";
import type { TClaim } from "@/lib/schema";
import { isPaidRequirementClaim } from "@/lib/paid";
import { ClaimRefs, type ClaimMap } from "./ClaimRefs";
import { Card } from "./ui";

/** Fees a developer must pay for OAuth/API access or approval. Renders nothing when no claim qualifies. */
export function PaidRequirements({ claims }: { claims: ClaimMap }) {
  const accepted = Object.values(claims).filter((c: TClaim) => isPaidRequirementClaim(c));
  if (accepted.length === 0) return null;
  return (
    <Card className="mt-3">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold"><CircleDollarSign className="size-4 text-muted-foreground" aria-hidden />Paid requirements</h3>
      <ul className="mt-2 space-y-2">
        {accepted.map((c) => (
          <li key={c.key} className="text-sm">
            <div>{c.statement}</div>
            <div className="mt-1"><ClaimRefs keys={[c.key]} claims={claims} /></div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
