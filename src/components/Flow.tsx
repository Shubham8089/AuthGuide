import type { TGuide } from "@/lib/schema";

function Box({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "accent" | "soft" | "dashed" }) {
  const cls = {
    plain: "border-border bg-white",
    accent: "border-accent bg-blue-50 text-blue-900",
    soft: "border-border bg-card text-muted",
    dashed: "border-dashed border-border bg-white text-muted",
  }[tone];
  return <div className={`rounded-lg border px-3 py-2 text-sm font-medium ${cls}`}>{children}</div>;
}
const Arrow = ({ down = false }: { down?: boolean }) => (
  <span className="select-none text-muted" aria-hidden>{down ? "↓" : "→"}</span>
);

const RESEARCH = ["Resolve", "Discover", "Fetch", "Extract", "Community", "Synthesize", "Verify"];

export function ProcessFlow() {
  return (
    <figure aria-label="Process flow" className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <Box tone="accent">Search</Box>
        <Arrow down />
        <Box>Library hit?</Box>
        <div className="grid w-full gap-4 sm:grid-cols-2">
          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-medium text-muted">Yes</span>
            <Box>Ready guide</Box>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-medium text-muted">No</span>
            <Box tone="soft">Live research</Box>
            <ol className="flex flex-wrap justify-center gap-1.5">
              {RESEARCH.map((r, i) => (
                <li key={r} className="flex items-center gap-1.5 text-xs">
                  <span className="rounded-full border border-border bg-white px-2 py-0.5">{r}</span>
                  {i < RESEARCH.length - 1 && <span className="text-muted" aria-hidden>→</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>
        <Arrow down />
        <Box>Intake</Box>
        <Arrow down />
        <Box tone="accent">Tailored guide</Box>
        <Arrow down />
        <Box tone="dashed">Drafts (optional)</Box>
      </div>
    </figure>
  );
}

const OWNER_STYLE: Record<string, { label: string; bg: string; fg: string }> = {
  developer: { label: "You", bg: "#dbeafe", fg: "#1e40af" },
  agent: { label: "Agent", bg: "#ede9fe", fg: "#5b21b6" },
  provider: { label: "Provider", bg: "#fef3c7", fg: "#92400e" },
  both: { label: "You + agent", bg: "#d1fae5", fg: "#065f46" },
};

export function StepsFlow({ steps }: { steps: TGuide["steps"] }) {
  const sorted = [...steps].sort((a, b) => a.order - b.order);
  if (!sorted.length) return null;
  return (
    <ol className="mb-4 flex flex-wrap items-center gap-1.5" aria-label="Steps overview">
      {sorted.map((s, i) => {
        const o = OWNER_STYLE[s.owner] ?? OWNER_STYLE.developer;
        return (
          <li key={s.order} className="flex items-center gap-1.5">
            <a href={`#step-${s.order}`} title={s.title}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
              style={{ background: o.bg, color: o.fg }}>
              <span className="font-semibold">{s.order}</span> {o.label}
            </a>
            {i < sorted.length - 1 && <span className="text-muted" aria-hidden>→</span>}
          </li>
        );
      })}
    </ol>
  );
}
