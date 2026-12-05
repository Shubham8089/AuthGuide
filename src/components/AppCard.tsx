import Link from "next/link";
import { ArrowUpRight, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ConfidencePill, DifficultyPill } from "./ui";

export type AppCardData = {
  slug: string; name: string; category: string | null; summary: string | null;
  overall_confidence: string | null; difficulty: string | null; is_seeded: boolean; approval_wait?: string | null;
};

export function AppCard({ app }: { app: AppCardData }) {
  return (
    <Link href={`/apps/${app.slug}`} className="group flex h-full flex-col rounded-lg border border-border bg-card p-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-1 font-semibold">{app.name}<ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden /></h3>
        <Badge variant="outline" className="text-muted-foreground">{app.is_seeded ? "Seeded" : "AI"}</Badge>
      </div>
      {app.category && <p className="text-xs text-muted-foreground">{app.category}</p>}
      {app.summary && <p className="mt-2 line-clamp-2 text-sm text-foreground/80">{app.summary}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
        <DifficultyPill d={app.difficulty} />
        <ConfidencePill level={app.overall_confidence} prefix="Confidence:" />
        {app.approval_wait && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" aria-hidden />Wait {app.approval_wait}</span>}
      </div>
    </Link>
  );
}
