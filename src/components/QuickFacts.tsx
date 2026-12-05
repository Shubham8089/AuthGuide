import type { TQuickFacts } from "@/lib/schema";

const LABELS: [keyof TQuickFacts, string][] = [
  ["selfServeSignup", "Self-serve sign-up"], ["freeTier", "Free tier"], ["freeSignup", "Free signup"], ["sandbox", "Sandbox"], ["oauth", "OAuth 2.0"], ["apiKey", "API key"], ["reviewRequired", "Review required"],
];
const ANSWER = {
  yes: { icon: "\u2713", text: "Yes", bg: "var(--high-bg)", fg: "var(--high-fg)" },
  no: { icon: "\u2013", text: "No", bg: "var(--unknown-bg)", fg: "var(--unknown-fg)" },
  unknown: { icon: "?", text: "Unknown", bg: "var(--medium-bg)", fg: "var(--medium-fg)" },
} as const;
const DOT: Record<string, string> = { high: "var(--high-fg)", medium: "#d97706", low: "var(--low-fg)", unknown: "#a8a29e" };

/** Compact yes/no chips. Renders nothing for old guides without quickFacts. */
export function QuickFactsRow({ facts }: { facts?: TQuickFacts | null }) {
  if (!facts) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2" aria-label="Quick facts">
      {LABELS.map(([k, label]) => {
        const f = facts[k];
        if (!f) return null;
        const a = ANSWER[f.answer] ?? ANSWER.unknown;
        const conf = f.confidence ?? "unknown";
        return (
          <li key={k} title={f.note || undefined} className="rounded-lg border border-border bg-card px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium">{label}</span>
              <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium" style={{ background: a.bg, color: a.fg }}>
                <span aria-hidden>{a.icon}</span>{a.text}
              </span>
              <span className="h-2 w-2 rounded-full" style={{ background: DOT[conf] ?? DOT.unknown }} title={`Confidence: ${conf}`} aria-label={`Confidence ${conf}`} />
            </div>
            {f.note && <div className="mt-0.5 text-xs text-muted">{f.note}</div>}
          </li>
        );
      })}
    </ul>
  );
}
