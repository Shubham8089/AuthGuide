"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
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
        }}
      >
        <label htmlFor="q" className="sr-only">App name or website</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="q" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
            placeholder="Search apps, or enter a name or site"
            className="h-11 pl-10 shadow-xs"
          />
        </div>
      </form>
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--low-fg)" }}>{error}</p>}

      {n.length >= 2 && matches.length === 0 && <NotInLibrary query={q.trim()} busy={busy} onGenerate={generate} />}

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((a) => <AppCard key={a.slug} app={a} />)}
      </div>
    </div>
  );
}
