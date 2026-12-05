import type { TClaim } from "@/lib/schema";

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Visible "Tested <date>: <statement>" chip for the verdict/quick-facts area. Expands to list every tested claim. Renders nothing without tested claims. */
export function TestedChip({ claims, fallbackDate }: { claims: TClaim[]; fallbackDate?: string | null }) {
  const tested = claims.filter((c) => c.tested);
  if (!tested.length) return null;
  const dateOf = (c: TClaim) => {
    const d = c.evidence.find((e) => e.sourceDate && !Number.isNaN(Date.parse(e.sourceDate)))?.sourceDate ?? fallbackDate ?? null;
    return d && !Number.isNaN(Date.parse(d)) ? fmt(d) : null;
  };
  const first = tested[0];
  const d = dateOf(first);
  return (
    <details className="mt-3 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs" aria-label="Tested claims">
      <summary className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full px-1.5 py-0.5 font-medium" style={{ background: "var(--high-bg)", color: "var(--high-fg)" }}>{"✓"} Tested{d ? ` ${d}` : ""}</span>
        <span>{clip(first.statement, 80)}</span>
        {tested.length > 1 && <span className="text-muted underline decoration-dotted">+{tested.length - 1} more</span>}
      </summary>
      <ul className="mt-2 space-y-1 border-t border-border pt-2">
        {tested.map((c) => (
          <li key={c.key}><span className="text-muted">{dateOf(c) ?? "Tested"}:</span> {clip(c.statement, 160)}</li>
        ))}
      </ul>
      <p className="mt-1 text-muted">Observed by an AuthGuide probe.</p>
    </details>
  );
}
