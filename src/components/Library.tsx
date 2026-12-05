"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GuideMockup } from "./GuideMockup";
import { AppCard, type AppCardData } from "./AppCard";
import { NotInLibrary } from "./NotInLibrary";

export function Library({ apps }: { apps: AppCardData[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = q.trim().toLowerCase();
  const matches = apps.filter((a) => !n || a.name.toLowerCase().includes(n) || a.slug.includes(n) || (a.category ?? "").toLowerCase().includes(n));

  async function generate(website?: string) {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(website ? { query: q.trim(), website } : { query: q.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not start the research. Try again.");
      router.push(data.slug ? `/apps/${data.slug}` : `/jobs/${data.jobId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the research. Try again.");
      setBusy(false);
    }
  }

  const EXAMPLES = ["Google Drive", "Slack", "Jira"];

  return (
    <div>
      <section className="grid items-center gap-10 pb-10 pt-2 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12 lg:pb-12">
        <div className="min-w-0">
          <h1 className="text-4xl font-semibold leading-[1.03] tracking-[-0.035em] sm:text-5xl">Efficient way to build OAuth</h1>
          <p className="mt-4 max-w-[30rem] text-base text-muted-foreground sm:text-[17px] sm:leading-relaxed">Get the shortest path to a working setup: exact steps, hidden blockers and faster alternatives.</p>
          <form
            className="mt-7 max-w-[32rem]"
            onSubmit={(e) => {
              e.preventDefault();
              if (matches.length === 1) router.push(`/apps/${matches[0].slug}`);
            }}
          >
            <label htmlFor="q" className="sr-only">App name or website</label>
            <div className="flex items-center gap-2 rounded-lg border border-input bg-background py-1.5 pl-3.5 pr-1.5 shadow-xs">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input
                id="q" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
                placeholder="Search an app, e.g. Google Drive, Slack, Jira"
                className="h-9 min-w-0 flex-1 truncate max-sm:h-11 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              <Button type="submit" className="h-9 px-3.5">Find guide<ArrowRight aria-hidden /></Button>
            </div>
          </form>
          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            Try:
            {EXAMPLES.map((name) => {
              const hit = apps.find((a) => a.name.toLowerCase() === name.toLowerCase());
              const cls = "inline-flex min-h-11 items-center rounded-md border border-border bg-background px-3 text-[13px] text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-8 sm:px-2.5";
              return hit
                ? <Link key={name} href={`/apps/${hit.slug}`} className={cls}>{name}</Link>
                : <button key={name} type="button" onClick={() => setQ(name)} className={cls}>{name}</button>;
            })}
          </div>
          {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--low-fg)" }}>{error}</p>}
          {n.length >= 2 && matches.length === 0 && <div className="max-w-[32rem]"><NotInLibrary query={q.trim()} busy={busy} onGenerate={generate} /></div>}
        </div>
        <GuideMockup />
      </section>

      <section className="border-t border-border pt-8">
        <h2 className="text-lg font-semibold tracking-tight">All guides<span className="ml-2 text-sm font-normal text-muted-foreground">{matches.length}</span></h2>
        {apps.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No guides yet. Search for an app above to research the first one.</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          {matches.map((a) => <div key={a.slug} className="grow basis-full sm:basis-[calc(50%-0.375rem)] lg:basis-[calc(33.333%-0.5rem)]"><AppCard app={a} /></div>)}
        </div>
      </section>
    </div>
  );
}
