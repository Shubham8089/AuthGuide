"use client";
import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Candidate = { domain: string; url: string; title: string; description: string };

/** Shown when search has no library match: pick a candidate site or type the website, then generate. */
export function NotInLibrary({ query, busy, onGenerate }: { query: string; busy: boolean; onGenerate: (website: string) => void }) {
  const [cands, setCands] = useState<Candidate[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setCands(null); setPicked(null); setNote(null);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/resolve?q=${encodeURIComponent(query)}`, { signal: ctl.signal });
        const data = await res.json();
        if (!res.ok) { setNote(data?.error?.message ?? "Lookup failed"); setCands([]); return; }
        setCands(data.candidates ?? []);
      } catch (e) {
        if ((e as Error).name !== "AbortError") { setNote("Lookup failed"); setCands([]); }
      }
    }, 600);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [query]);

  const website = typed.trim() || picked;

  return (
    <div className="mt-4 rounded-lg border border-dashed border-border bg-muted/40 p-4 text-sm">
      <p className="mb-3 font-medium">Not in the library.</p>

      {cands === null ? (
        <p className="mb-3 flex items-center gap-1.5 text-muted-foreground" aria-live="polite"><Loader2 className="size-3.5 animate-spin" aria-hidden />Looking…</p>
      ) : cands.length ? (
        <>
        <p className="mb-2 text-muted-foreground">Is it one of these?</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {cands.map((c) => (
            <button
              key={c.domain} type="button" title={c.description || c.title}
              aria-pressed={picked === c.domain}
              onClick={() => { setPicked(picked === c.domain ? null : c.domain); setTyped(""); }}
              className={cn("max-w-full rounded-md border px-3 py-1.5 text-left transition-colors", picked === c.domain ? "border-primary bg-background font-medium ring-1 ring-primary" : "border-border bg-background hover:bg-muted")}
            >
              <span className="block">{c.domain}</span>
              <span className="block max-w-[16rem] truncate text-xs font-normal text-muted-foreground">{c.title}</span>
            </button>
          ))}
        </div>
        </>
      ) : (
        <p className="mb-3 text-muted-foreground">{note ?? "Not sure? Enter its website."}</p>
      )}

      <label htmlFor="site" className="mb-1.5 block text-muted-foreground">Or enter its website</label>
      <Input
        id="site" value={typed} onChange={(e) => { setTyped(e.target.value); if (e.target.value) setPicked(null); }}
        placeholder="pactbase.in" autoComplete="off" inputMode="url"
        className="mb-3"
      />
      <Button type="button" disabled={busy || !website} onClick={() => website && onGenerate(website)}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}{busy ? "Starting…" : "Generate guide"}
      </Button>
      <span className="ml-3 text-muted-foreground">~3 min</span>
    </div>
  );
}
