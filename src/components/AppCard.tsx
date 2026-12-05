import Link from "next/link";
import { ConfidencePill, DifficultyPill } from "./ui";

export type AppCardData = {
  slug: string; name: string; category: string | null; summary: string | null;
  overall_confidence: string | null; difficulty: string | null; is_seeded: boolean; approval_wait?: string | null;
};

export function AppCard({ app }: { app: AppCardData }) {
  return (
    <Link href={`/apps/${app.slug}`} className="block rounded-lg border border-border bg-card p-4 transition-colors hover:border-accent">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{app.name}</h3>
        <span className="text-xs text-muted">{app.is_seeded ? "Seeded" : "Generated"}</span>
      </div>
      {app.category && <p className="text-xs text-muted">{app.category}</p>}
      {app.summary && <p className="mt-2 line-clamp-2 text-sm">{app.summary}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <DifficultyPill d={app.difficulty} />
        <ConfidencePill level={app.overall_confidence} prefix="Confidence:" />
        {app.approval_wait && <span className="text-xs text-muted">Wait: {app.approval_wait}</span>}
      </div>
    </Link>
  );
}
