import type { ReactNode } from "react";
import { ExternalLink, FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card as ShCard } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type Conf = "high" | "medium" | "low" | "unknown";
const CONF_LABEL: Record<Conf, string> = { high: "High", medium: "Medium", low: "Low", unknown: "Unknown" };
const ORDER: Conf[] = ["unknown", "low", "medium", "high"];

export function lowest(levels: Conf[]): Conf {
  if (!levels.length) return "unknown";
  return levels.reduce((a, b) => (ORDER.indexOf(b) < ORDER.indexOf(a) ? b : a));
}

function Dot({ tone }: { tone: Conf }) {
  return <span aria-hidden className="size-1.5 rounded-full" style={{ background: `var(--${tone}-dot)` }} />;
}

export function ConfidencePill({ level, prefix }: { level: Conf | string | null; prefix?: string }) {
  const l = (["high", "medium", "low", "unknown"].includes(level ?? "") ? level : "unknown") as Conf;
  return (
    <Badge variant={l} className="gap-1.5">
      <Dot tone={l} />
      {prefix ? `${prefix} ` : ""}{CONF_LABEL[l]}
    </Badge>
  );
}

const TIER_LABEL: Record<string, string> = {
  official: "Official", provider_community: "Provider forum", dev_community: "Community", other: "Other",
};
export function SourceChip({ url, tier }: { url: string; tier: string }) {
  let host = url;
  try { host = new URL(url).host; } catch {}
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border bg-background px-1.5 py-0.5 text-xs max-sm:min-h-11 max-sm:px-2.5 transition-colors hover:bg-muted">
      <span className="font-medium">{TIER_LABEL[tier] ?? tier}</span>
      <span className="truncate text-muted-foreground">{host}</span>
      <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden />
    </a>
  );
}

export function TestedBadge({ date }: { date?: string | null }) {
  const d = date && !Number.isNaN(Date.parse(date)) ? new Date(date).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" }) : null;
  return (
    <Badge variant="outline" title="Observed by an AuthGuide probe">
      <FlaskConical aria-hidden />{d ? `Tested ${d}` : "Tested"}
    </Badge>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <ShCard className={cn("p-4", className)}>{children}</ShCard>;
}

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-10">
      <h2 className="mb-3 text-base font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

const DIFF_LABEL: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard", very_hard: "Very hard", unknown: "Unknown" };
const DIFF_TONE: Record<string, Conf> = { easy: "high", medium: "medium", hard: "low", very_hard: "low", unknown: "unknown" };
export function DifficultyPill({ d }: { d: string | null }) {
  const key = d && DIFF_LABEL[d] ? d : "unknown";
  const tone = DIFF_TONE[key];
  return (
    <Badge variant={tone} className="gap-1.5">
      <Dot tone={tone} />
      {key === "unknown" ? "Effort: Unknown" : `Effort: ${DIFF_LABEL[key]}`}
    </Badge>
  );
}
