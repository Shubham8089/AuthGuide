import { Check, HelpCircle, Minus } from "lucide-react";
import type { TQuickFacts } from "@/lib/schema";
import { Badge } from "@/components/ui/badge";

const LABELS: [keyof TQuickFacts, string][] = [
  ["selfServeSignup", "Self-serve sign-up"], ["freeTier", "Free tier"], ["freeSignup", "Free signup"], ["sandbox", "Sandbox"], ["oauth", "OAuth 2.0"], ["apiKey", "API key"], ["reviewRequired", "Review required"],
];
const ANSWER = {
  yes: { Icon: Check, text: "Yes", variant: "high" },
  no: { Icon: Minus, text: "No", variant: "unknown" },
  unknown: { Icon: HelpCircle, text: "Unknown", variant: "medium" },
} as const;
const DOT: Record<string, string> = { high: "var(--high-dot)", medium: "var(--medium-dot)", low: "var(--low-dot)", unknown: "var(--unknown-dot)" };

/** Compact yes/no chips. Renders nothing for old guides without quickFacts. */
export function QuickFactsRow({ facts }: { facts?: TQuickFacts | null }) {
  if (!facts) return null;
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Quick facts">
      {LABELS.map(([k, label]) => {
        const f = facts[k];
        if (!f) return null;
        const a = ANSWER[f.answer] ?? ANSWER.unknown;
        const conf = f.confidence ?? "unknown";
        return (
          <li key={k} title={f.note || undefined} className="min-w-0 rounded-lg border border-border bg-background px-2.5 py-1.5">
            <div className="truncate text-xs font-medium">{label}</div>
            <div className="mt-1 flex items-center gap-1.5 text-xs">
              <Badge variant={a.variant}><a.Icon aria-hidden />{a.text}</Badge>
              <span className="size-2 shrink-0 rounded-full" style={{ background: DOT[conf] ?? DOT.unknown }} title={`Confidence: ${conf}`} aria-label={`Confidence ${conf}`} />
            </div>
            {f.note && <div className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{f.note}</div>}
          </li>
        );
      })}
    </ul>
  );
}
