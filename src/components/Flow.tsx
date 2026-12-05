import type { TGuide } from "@/lib/schema";

/* ---------- Process flowchart (SVG) ---------- */

const RESEARCH_ROW1 = ["Resolve", "Discover", "Fetch", "Extract"];
const RESEARCH_ROW2 = ["Community", "Synthesize", "Verify"];

// Shared flowchart palette (matches globals.css tokens).
const INK = "#1f1f1e";
const STROKE = "#c9c9c4";
const LINE = "#8d8d88";
const SUBTLE = "#6e6e6a";

function Node({ x, y, w, h, label, sub, tone = "plain" }: {
  x: number; y: number; w: number; h: number; label: string; sub?: string; tone?: "plain" | "accent" | "dashed" | "start";
}) {
  const fill = tone === "accent" ? "#f1f1ee" : tone === "start" ? INK : "#ffffff";
  const stroke = tone === "accent" || tone === "start" ? INK : STROKE;
  const color = tone === "start" ? "#fafaf9" : INK;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={tone === "start" ? h / 2 : 8} fill={fill} stroke={stroke}
        strokeWidth={1.25} strokeDasharray={tone === "dashed" ? "5 4" : undefined} />
      <text x={x + w / 2} y={y + h / 2 + (sub ? -3 : 4)} textAnchor="middle" fontSize={13} fontWeight={600} fill={color}>{label}</text>
      {sub && <text x={x + w / 2} y={y + h / 2 + 13} textAnchor="middle" fontSize={10.5} fill={SUBTLE}>{sub}</text>}
    </g>
  );
}

function Chip({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <rect x={x} y={y} width={84} height={26} rx={13} fill="#ffffff" stroke={STROKE} />
      <text x={x + 42} y={y + 17} textAnchor="middle" fontSize={11.5} fill={INK}>{label}</text>
    </g>
  );
}

const line = { stroke: LINE, strokeWidth: 1.25, fill: "none", markerEnd: "url(#arr)" } as const;

export function ProcessFlow() {
  return (
    <figure aria-label="Process flowchart" className="rounded-lg border border-border bg-card p-3 sm:p-4">
      <svg viewBox="0 0 720 600" role="img" className="h-auto w-full" style={{ maxWidth: 720, margin: "0 auto", display: "block" }}>
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill={LINE} />
          </marker>
        </defs>

        <Node x={270} y={10} w={180} h={36} label="Search an app" tone="start" />
        <path d="M360 46V76" {...line} />

        {/* decision */}
        <polygon points="360,76 450,121 360,166 270,121" fill="#fdf3dc" stroke="#d99a0b" strokeWidth={1.25} />
        <text x={360} y={125} textAnchor="middle" fontSize={13} fontWeight={600} fill={INK}>In library?</text>

        {/* yes branch */}
        <path d="M270 121H150" {...line} />
        <text x={210} y={113} textAnchor="middle" fontSize={11} fontWeight={600} fill="#166534">Yes</text>
        <Node x={30} y={103} w={120} h={36} label="Ready guide" />
        <path d="M90 139V440H270" {...line} />

        {/* no branch */}
        <path d="M360 166V210" {...line} />
        <text x={374} y={192} fontSize={11} fontWeight={600} fill="#b42318">No</text>
        <rect x={170} y={210} width={380} height={166} rx={10} fill="#f7f7f5" stroke={STROKE} strokeDasharray="5 4" />
        <text x={360} y={232} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={INK}>Live research · 1–4 min</text>
        {RESEARCH_ROW1.map((r, i) => (
          <g key={r}>
            <Chip x={186 + i * 92} y={248} label={r} />
            {i < 3 && <path d={`M${270 + i * 92} 261H${278 + i * 92}`} {...line} />}
          </g>
        ))}
        {RESEARCH_ROW2.map((r, i) => (
          <g key={r}>
            <Chip x={232 + i * 92} y={310} label={r} />
            {i < 2 && <path d={`M${316 + i * 92} 323H${324 + i * 92}`} {...line} />}
          </g>
        ))}
        <path d="M444 274V292H274V310" {...line} />
        <text x={360} y={360} textAnchor="middle" fontSize={10.5} fill={SUBTLE}>Every quote is checked against the page</text>

        <path d="M360 376V422" {...line} />

        <Node x={270} y={422} w={180} h={36} label="Short intake" sub="optional" />
        <path d="M360 458V488" {...line} />
        <Node x={250} y={488} w={220} h={36} label="Tailored guide" tone="accent" />
        <path d="M360 524V548" {...line} />
        <Node x={270} y={548} w={180} h={36} label="Drafts on request" tone="dashed" />
      </svg>
    </figure>
  );
}

/* ---------- Steps flowchart (per guide) ---------- */

const OWNER_STYLE: Record<string, { label: string; bg: string; fg: string; bar: string }> = {
  developer: { label: "You", bg: "#e9eef7", fg: "#2a4a86", bar: "#4a6fb5" },
  agent: { label: "Agent", bg: "#efeaf8", fg: "#5b3a93", bar: "#8a6cc4" },
  provider: { label: "Provider", bg: "#fdf3dc", fg: "#8a4b08", bar: "#d99a0b" },
  both: { label: "You + agent", bg: "#e8f5ec", fg: "#166534", bar: "#22a05a" },
};

function Down() {
  return (
    <svg width="16" height="22" viewBox="0 0 16 22" aria-hidden className="mx-auto block">
      <path d="M8 0V16" stroke={LINE} strokeWidth="1.25" />
      <path d="M3 13L8 20L13 13z" fill={LINE} />
    </svg>
  );
}

function Terminal({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-fit rounded-full bg-primary px-4 py-1 text-xs font-medium text-primary-foreground">{children}</div>;
}

export function StepsFlow({ steps }: { steps: TGuide["steps"] }) {
  const sorted = [...steps].sort((a, b) => a.order - b.order);
  if (!sorted.length) return null;
  return (
    <div className="mb-4" aria-label="Steps flowchart">
      <Terminal>Start</Terminal>
      {sorted.map((s) => {
        const o = OWNER_STYLE[s.owner] ?? OWNER_STYLE.developer;
        const wait = s.waitTime && s.waitTime.toLowerCase() !== "none" ? s.waitTime : null;
        return (
          <div key={s.order}>
            <Down />
            <a href={`#step-${s.order}`}
              className="block rounded-lg border border-border bg-card px-3 py-2 no-underline transition-colors hover:bg-muted"
              style={{ borderLeft: `3px solid ${o.bar}` }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold">{s.order}. {s.title}</span>
                <span className="rounded-md px-1.5 py-0.5 text-xs font-medium" style={{ background: o.bg, color: o.fg }}>{o.label}</span>
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {s.effort}{wait ? ` · Wait: ${wait}` : ""}
              </div>
            </a>
          </div>
        );
      })}
      <Down />
      <Terminal>Done</Terminal>
    </div>
  );
}
