"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Ev = { id: number; step: string };
type Job = { status: string; appSlug: string | null; error?: string | null; events: Ev[] };

export const CHECKLIST = ["Find the site", "Read the docs", "Collect facts", "Check community", "Write the guide", "Verify quotes", "Ready"] as const;

/** Server step name -> checklist row (1-based). Server step names are unchanged. */
const STEP_ROW: Record<string, number> = { resolve: 1, discover: 2, fetch: 2, extract: 3, community: 4, synthesize: 5, verify: 6, done: 7 };

export const fmtElapsed = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Presentational checklist. `row` is the current row (1-7); rows before it are done, `row` 7 with status "done" is all done. */
export function JobChecklist({ row, status, elapsed, slug }: { row: number; status: string; elapsed: number; slug?: string | null }) {
  const failed = status === "failed";
  const done = status === "done";
  return (
    <div>
      <ol className="space-y-1" aria-label="Research progress">
        {CHECKLIST.map((label, i) => {
          const n = i + 1;
          const state = done || n < row ? "done" : n === row && !failed ? "current" : "pending";
          return (
            <li key={label} className="flex min-h-11 items-center gap-3 text-[15px]" aria-current={state === "current" ? "step" : undefined}>
              <span className="grid size-6 shrink-0 place-items-center" aria-hidden>
                {state === "done" ? (
                  <span className="grid size-5 place-items-center rounded-full bg-foreground text-background"><Check className="size-3.5" strokeWidth={3} /></span>
                ) : state === "current" ? (
                  <Loader2 className="size-5 animate-spin text-foreground" />
                ) : (
                  <span className="size-5 rounded-full border-2 border-border" />
                )}
              </span>
              <span className={cn(state === "pending" ? "text-muted-foreground" : "text-foreground", state === "current" && "font-medium")}>
                {label}<span className="sr-only">{state === "done" ? ", done" : state === "current" ? ", in progress" : ", waiting"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm tabular-nums text-muted-foreground" aria-live="off">
        {done ? "Finished in" : "Elapsed"} {fmtElapsed(elapsed)}
      </p>
      {done && slug && (
        <p className="mt-4 text-sm">Guide ready. <Link className="underline underline-offset-2" href={`/apps/${slug}`}>Open it</Link></p>
      )}
      {failed && (
        <div className="mt-6 rounded-lg border border-border bg-card p-4 text-sm">
          <p role="alert">We could not finish this one. The site may be hard to read automatically, so you can enter its website yourself and we will try again.</p>
          <Link href="/" className="mt-2 inline-flex min-h-11 items-center font-medium underline underline-offset-2">Enter the website manually</Link>
        </div>
      )}
    </div>
  );
}

export function JobTimeline({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [row, setRow] = useState(1);
  const [status, setStatus] = useState("queued");
  const [slug, setSlug] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const last = useRef(0);
  const startedAt = useRef(Date.now());
  const finished = useRef(false);

  useEffect(() => {
    const t = setInterval(() => { if (!finished.current) setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)); }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const res = await fetch(`/api/jobs/${jobId}?after=${last.current}`, { cache: "no-store" });
        if (res.status === 404) { finished.current = true; setStatus("failed"); return; }
        const j = (await res.json()) as Job;
        if (stop) return;
        if (j.events.length) {
          last.current = Math.max(last.current, ...j.events.map((e) => e.id));
          const rows = j.events.map((e) => STEP_ROW[e.step] ?? 0);
          setRow((r) => Math.max(r, ...rows));
        }
        setStatus(j.status);
        if (j.appSlug) setSlug(j.appSlug);
        if (j.status === "done" && j.appSlug) { finished.current = true; setTimeout(() => router.push(`/apps/${j.appSlug}`), 1200); return; }
        if (j.status === "failed") { finished.current = true; return; }
      } catch { /* transient; keep polling */ }
      if (!stop) timer = setTimeout(tick, 1500);
    }
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [jobId, router]);

  return <JobChecklist row={row} status={status} elapsed={elapsed} slug={slug} />;
}
