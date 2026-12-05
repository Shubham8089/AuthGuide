import type { TGuide } from "@/lib/schema";

/* ---------- Process flowchart (SVG) ---------- */

const RESEARCH_ROW1 = ["Resolve", "Discover", "Fetch", "Extract"];
const RESEARCH_ROW2 = ["Community", "Synthesize", "Verify"];

function Node({ x, y, w, h, label, sub, tone = "plain" }: {
  x: number; y: number; w: number; h: number; label: string; sub?: string; tone?: "plain" | "accent" | "dashed" | "start";
}) {
  const fill = tone === "accent" ? "#eff6ff" : tone === "start" ? "#111827" : "#ffffff";
  const stroke = tone === "accent" ? "#2563eb" : tone === "start" ? "#111827" : "#9ca3af";
  const color = tone === "start" ? "#ffffff" : "#111827";
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={tone === "start" ? h / 2 : 8} fill={fill} stroke={stroke}
        strokeWidth={1.5} strokeDasharray={tone === "dashed" ? "5 4" : undefined} />
      <text x={x + w / 2} y={y + h / 2 + (sub ? -3 : 4)} textAnchor="middle" fontSize={13} fontWeight={600} fill={color}>{label}</text>
      {sub && <text x={x + w / 2} y={y + h / 2 + 13} textAnchor="middle" fontSize={10.5} fill="#6b7280">{sub}</text>}
    </g>
  );
}

function Chip({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <rect x={x} y={y} width={84} height={26} rx={13} fill="#ffffff" stroke="#9ca3af" />
      <text x={x + 42} y={y + 17} textAnchor="middle" fontSize={11.5} fill="#111827">{label}</text>
    </g>
  );
}

const line = { stroke: "#6b7280", strokeWidth: 1.5, fill: "none", markerEnd: "url(#arr)" } as const;

export function ProcessFlow() {
  return (
    <figure aria-label="Process flowchart" className="rounded-lg border border-border bg-white p-3 sm:p-4">
      <svg viewBox="0 0 720 600" role="img" className="h-auto w-full" style={{ maxWidth: 720, margin: "0 auto", display: "block" }}>
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="#6b7280" />
          </marker>
        </defs>

        <Node x={270} y={10} w={180} h={36} label="Search an app" tone="start" />
        <path d="M360 46V76" {...line} />

        {/* decision */}
        <polygon points="360,76 450,121 360,166 270,121" fill="#fffbeb" stroke="#d97706" strokeWidth={1.5} />
        <text x={360} y={125} textAnchor="middle" fontSize={13} fontWeight={600} fill="#111827">In library?</text>

        {/* yes branch */}
        <path d="M270 121H150" {...line} />
        <text x={210} y={113} textAnchor="middle" fontSize={11} fontWeight={600} fill="#047857">Yes</text>
        <Node x={30} y={103} w={120} h={36} label="Ready guide" />
        <path d="M90 139V440H270" {...line} />

        {/* no branch */}
        <path d="M360 166V210" {...line} />
        <text x={374} y={192} fontSize={11} fontWeight={600} fill="#b91c1c">No</text>
        <rect x={170} y={210} width={380} height={166} rx={10} fill="#f9fafb" stroke="#9ca3af" strokeDasharray="5 4" />
        <text x={360} y={232} textAnchor="middle" fontSize={12.5} fontWeight={700} fill="#111827">Live research · 1–4 min</text>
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
        <text x={360} y={360} textAnchor="middle" fontSize={10.5} fill="#6b7280">Every quote is checked against the page</text>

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
  developer: { label: "You", bg: "#dbeafe", fg: "#1e40af", bar: "#2563eb" },
  agent: { label: "Agent", bg: "#ede9fe", fg: "#5b21b6", bar: "#7c3aed" },
  provider: { label: "Provider", bg: "#fef3c7", fg: "#92400e", bar: "#d97706" },
  both: { label: "You + agent", bg: "#d1fae5", fg: "#065f46", bar: "#059669" },
};

function Down() {
  return (
    <svg width="16" height="22" viewBox="0 0 16 22" aria-hidden className="mx-auto block">
      <path d="M8 0V16" stroke="#6b7280" strokeWidth="1.5" />
      <path d="M3 13L8 20L13 13z" fill="#6b7280" />
    </svg>
  );
}

function Terminal({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-fit rounded-full bg-gray-900 px-4 py-1 text-xs font-semibold text-white">{children}</div>;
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
              className="block rounded-lg border border-border bg-white px-3 py-2 no-underline hover:bg-card"
              style={{ borderLeft: `5px solid ${o.bar}` }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{s.order}. {s.title}</span>
                <span className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: o.bg, color: o.fg }}>{o.label}</span>
              </div>
              <div className="mt-0.5 text-xs text-muted">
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
