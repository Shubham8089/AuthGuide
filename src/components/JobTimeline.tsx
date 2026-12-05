"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

type Ev = { id: number; step: string; message: string };
type Job = { status: string; appSlug: string | null; error?: string | null; events: Ev[] };

export function JobTimeline({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [events, setEvents] = useState<Ev[]>([]);
  const [status, setStatus] = useState("queued");
  const [error, setError] = useState<string | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const last = useRef(0);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const res = await fetch(`/api/jobs/${jobId}?after=${last.current}`, { cache: "no-store" });
        if (res.status === 404) { setStatus("failed"); setError("We could not find this job."); return; }
        const j = (await res.json()) as Job;
        if (stop) return;
        if (j.events.length) {
          last.current = Math.max(last.current, ...j.events.map((e) => e.id));
          setEvents((prev) => [...prev, ...j.events]);
        }
        setStatus(j.status);
        if (j.appSlug) setSlug(j.appSlug);
        if (j.status === "done" && j.appSlug) { setTimeout(() => router.push(`/apps/${j.appSlug}`), 1200); return; }
        if (j.status === "failed") { setError(j.error ?? "Research did not finish."); return; }
      } catch { /* transient; keep polling */ }
      if (!stop) timer = setTimeout(tick, 1500);
    }
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [jobId, router]);

  const running = status === "queued" || status === "running";
  return (
    <div>
      <ol className="space-y-3 border-l border-border pl-5" aria-live="polite" aria-label="Research progress">
        {events.map((e) => (
          <li key={e.id} className="relative text-sm">
            <span className="absolute -left-[1.55rem] top-2 size-2 rounded-full bg-foreground" />
            <span className="mr-2 text-xs uppercase tracking-wide text-muted-foreground">{e.step}</span>{e.message}
          </li>
        ))}
        {running && (
          <li className="relative text-sm text-muted-foreground">
            <Loader2 className="absolute -left-[1.7rem] top-1 size-3.5 animate-spin" aria-hidden />
            Researching
          </li>
        )}
      </ol>
      {status === "done" && slug && (
        <p className="mt-6 text-sm">Guide ready. <Link className="underline underline-offset-2" href={`/apps/${slug}`}>Open it</Link></p>
      )}
      {status === "failed" && (
        <div className="mt-6 rounded-lg border border-border bg-card p-4 text-sm">
          <p role="alert" style={{ color: "var(--low-fg)" }}>{error}</p>
          <Link href="/" className="mt-2 inline-flex min-h-11 items-center underline underline-offset-2">Back to the library</Link>
        </div>
      )}
    </div>
  );
}
