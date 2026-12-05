"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppCard, type AppCardData } from "./AppCard";

export function Library({ apps }: { apps: AppCardData[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = q.trim().toLowerCase();
  const matches = apps.filter((a) => !n || a.name.toLowerCase().includes(n) || a.slug.includes(n) || (a.category ?? "").toLowerCase().includes(n));

  async function generate() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: q.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Request failed");
      router.push(data.slug ? `/apps/${data.slug}` : `/jobs/${data.jobId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (matches.length === 1) router.push(`/apps/${matches[0].slug}`);
          else if (!matches.length && q.trim().length >= 2) generate();
        }}
      >
        <label htmlFor="q" className="sr-only">App name or website</label>
        <input
          id="q" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
          placeholder="Search an app, or enter a name or website (e.g. Attio, jira.atlassian.com)"
          className="w-full rounded-lg border border-border bg-card px-4 py-3 text-base outline-none focus:border-accent"
        />
      </form>
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--low-fg)" }}>{error}</p>}

      {n && matches.length === 0 && (
        <div className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm">
          <p className="mb-3">No guide for “{q.trim()}” yet. The agent can research it live (about 3 to 4 minutes).</p>
          <button type="button" disabled={busy || q.trim().length < 2} onClick={generate}
            className="rounded-lg bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50">
            {busy ? "Starting…" : `Generate a guide for “${q.trim()}”`}
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((a) => <AppCard key={a.slug} app={a} />)}
      </div>
    </div>
  );
}
