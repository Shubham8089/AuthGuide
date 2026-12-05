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
        <text x={360} y={232} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={INK}>Live research · 1 to 4 min</text>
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

/* ---------- Per-guide flowchart (built only from guide data) ---------- */

export const OWNER_STYLE: Record<string, { label: string; bg: string; fg: string; bar: string }> = {
  developer: { label: "You", bg: "#e9eef7", fg: "#2a4a86", bar: "#4a6fb5" },
  agent: { label: "Agent", bg: "#efeaf8", fg: "#5b3a93", bar: "#8a6cc4" },
  provider: { label: "Provider", bg: "#fdf3dc", fg: "#8a4b08", bar: "#d99a0b" },
  both: { label: "You", bg: "#e9eef7", fg: "#2a4a86", bar: "#4a6fb5" },
};

function Down({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2" aria-hidden>
      <svg width="16" height="22" viewBox="0 0 16 22" className="block">
        <path d="M8 0V16" stroke={LINE} strokeWidth="1.25" />
        <path d="M3 13L8 20L13 13z" fill={LINE} />
      </svg>
      {label && <span className="text-xs font-semibold text-muted-foreground">{label}</span>}
    </div>
  );
}

function Terminal({ children, done }: { children: React.ReactNode; done?: boolean }) {
  return (
    <div className={done ? "mx-auto w-fit rounded-full border px-5 py-1 text-xs font-semibold" : "mx-auto w-fit rounded-full bg-primary px-5 py-1 text-xs font-semibold text-primary-foreground"}
      style={done ? { background: "#ecfdf3", borderColor: "#6fcf97", color: "#15803d" } : undefined}>{children}</div>
  );
}

const FORK_KINDS = ["private_or_unpublished", "narrower_scopes", "sandbox_or_test_mode"];

export function StepsFlow({ guide }: { guide: TGuide }) {
  const steps = [...guide.steps].sort((a, b) => a.order - b.order);
  if (!steps.length) return null;

  // Blockers attach to a step only when they share a claim key with it (never invented).
  const blockersByStep = new Map<number, { i: number; b: TGuide["blockers"][number] }[]>();
  guide.blockers.forEach((b, i) => {
    if (!b.claimKeys.length) return;
    const hit = steps.find((s) => s.claimKeys.some((k) => b.claimKeys.includes(k)));
    if (!hit) return;
    blockersByStep.set(hit.order, [...(blockersByStep.get(hit.order) ?? []), { i, b }]);
  });
  const hasBlockers = blockersByStep.size > 0;

  // A fork only when review is stated as required AND the guide offers a path that avoids it.
  const reviewIdx = steps.findIndex((s) => s.claimKeys.some((k) => k.startsWith("review.")));
  const altIdx = guide.alternatives.findIndex((a) => FORK_KINDS.includes(a.kind));
  const fork = guide.quickFacts?.reviewRequired?.answer === "yes" && reviewIdx >= 0 && altIdx >= 0
    ? { before: reviewIdx, alt: guide.alternatives[altIdx], altIdx, note: guide.quickFacts.reviewRequired.note } : null;

  const owners = [...new Set(steps.map((s) => s.owner))].filter((o) => OWNER_STYLE[o]).filter((o, i, a) => a.findIndex((x) => OWNER_STYLE[x].label === OWNER_STYLE[o].label) === i);
  const attached = new Set([...blockersByStep.values()].flat().map((x) => x.i));
  const otherBlockers = guide.blockers.map((b, i) => ({ b, i })).filter(({ i }) => !attached.has(i));

  return (
    <div className="mb-5 rounded-lg border border-border bg-card p-3 sm:p-4" aria-label="Steps flowchart">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
        {owners.map((o) => <span key={o} className="rounded-full px-2 py-0.5 font-medium" style={{ background: OWNER_STYLE[o].bg, color: OWNER_STYLE[o].fg }}>{OWNER_STYLE[o].label}</span>)}
        {hasBlockers && <span className="inline-flex items-center gap-1"><span className="inline-block h-3.5 w-3.5 rounded-sm border" style={{ background: "#fef2f2", borderColor: "#f0b4b4", borderLeft: "3px solid #dc2626" }} />Blocker</span>}
        {fork && <span className="inline-flex items-center gap-1"><span className="inline-block size-3 rotate-45 border" style={{ background: "#fffbeb", borderColor: "#e5c77a" }} />Decision</span>}
      </div>

      <div className="grid gap-x-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Terminal>Start</Terminal><div className="hidden md:block" />
        {steps.map((s, idx) => {
          const o = OWNER_STYLE[s.owner] ?? OWNER_STYLE.developer;
          const wait = s.waitTime && s.waitTime.toLowerCase() !== "none" ? s.waitTime : null;
          const bl = blockersByStep.get(s.order) ?? [];
          return (
            <FlowRow key={s.order}
              before={fork && fork.before === idx ? <ForkBlock alt={fork.alt} altIdx={fork.altIdx} note={fork.note} /> : <><Down /><div className="hidden md:block" /></>}
              node={
                <a href={`#step-${s.order}`} className="block rounded-lg border border-border bg-background px-3 py-2 no-underline transition-colors hover:bg-muted max-sm:min-h-11"
                  style={{ borderLeft: `3px solid ${o.bar}` }}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-sm font-semibold"><span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-md bg-secondary text-xs tabular-nums">{s.order}</span>{s.title}</span>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: o.bg, color: o.fg }}>{o.label}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{s.effort}{wait ? ` · Wait: ${wait}` : ""}</div>
                </a>
              }
              blockers={bl.map(({ i, b }) => (
                <a key={i} href={`#blocker-${i}`} className="block rounded-lg border px-3 py-1.5 no-underline hover:brightness-95 max-sm:min-h-11"
                  style={{ background: "#fef2f2", borderColor: "#f0b4b4", borderLeft: "4px solid #dc2626" }}>
                  <span className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: "#dc2626" }}>Blocker</span>
                  <span className="block text-xs font-semibold leading-snug" style={{ color: "#7f1d1d" }}>{b.blocker}</span>
                </a>
              ))}
            />
          );
        })}
        <Down /><div className="hidden md:block" />
        <Terminal done>Done</Terminal>
      </div>

      {otherBlockers.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: "#dc2626" }}>Other blockers</div>
          <div className="flex flex-wrap gap-2">
            {otherBlockers.map(({ b, i }) => (
              <a key={i} href={`#blocker-${i}`} className="rounded-lg border px-3 py-1.5 text-xs font-semibold leading-snug no-underline hover:brightness-95 max-sm:flex max-sm:min-h-11 max-sm:items-center"
                style={{ background: "#fef2f2", borderColor: "#f0b4b4", borderLeft: "4px solid #dc2626", color: "#7f1d1d" }}>{b.blocker}</a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FlowRow({ before, node, blockers }: { before: React.ReactNode; node: React.ReactNode; blockers: React.ReactNode[] }) {
  return (
    <>
      {before}
      <div className="min-w-0">{node}</div>
      {blockers.length > 0 ? (
        <div className="relative mb-1 mt-1.5 min-w-0 space-y-1.5 border-l border-dashed pl-3 md:mb-0 md:mt-0 md:flex md:flex-col md:justify-center md:border-l-0 md:pl-5" style={{ borderColor: "#e08a8a" }}>
          <span aria-hidden className="absolute left-0 top-1/2 hidden w-5 border-t border-dashed md:block" style={{ borderColor: "#e08a8a" }} />
          {blockers}
        </div>
      ) : <div className="hidden md:block" />}
    </>
  );
}

function ForkBlock({ alt, altIdx, note }: { alt: TGuide["alternatives"][number]; altIdx: number; note: string }) {
  return (
    <>
      <Down />
      <div className="hidden md:block" />
      <div className="relative mx-auto flex w-full max-w-xs justify-center py-1">
        <a href={`#alt-${altIdx}`} className="block w-full px-8 py-4 text-center text-xs font-semibold leading-snug no-underline"
          style={{ background: "#fffbeb", color: "#78510a", clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)", minHeight: 88, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span className="max-w-[10rem]">Review required?</span>
        </a>
      </div>
      <div className="mt-1 min-w-0 rounded-lg border px-3 py-1.5 text-xs md:mt-0 md:self-center" style={{ background: "#fffbeb", borderColor: "#e5c77a", color: "#78510a" }}>
        <b>No:</b> <a href={`#alt-${altIdx}`} className="underline underline-offset-2 max-sm:inline-block max-sm:py-3">{alt.title}</a>
        <span className="block text-muted-foreground">Avoids review; see Alternatives.</span>
      </div>
      <Down label={`Yes${note ? `: ${note}` : ""}`} /><div className="hidden md:block" />
    </>
  );
}
