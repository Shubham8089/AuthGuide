"use client";
import { useState } from "react";
import { CopyButton } from "./CopyButton";
import { Markdown } from "./Markdown";

export type DraftType = { id: string; title: string };
type Result = { id: string; title: string; contentMd: string };

function Spinner() {
  return <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-accent" aria-hidden />;
}

function DraftRow({ slug, guideId, d }: { slug: string; guideId?: string; d: DraftType }) {
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/draft", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, ...(guideId ? { guideId } : {}), artifactId: d.id }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error?.message ?? "Failed");
      setRes(data.artifact as Result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally { setBusy(false); }
  }

  function download() {
    if (!res) return;
    const url = URL.createObjectURL(new Blob([res.contentMd], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${res.id}.md`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{d.title}</h3>
        {res ? (
          <div className="flex gap-2">
            <CopyButton text={res.contentMd} />
            <button type="button" onClick={download} className="rounded border border-border bg-white px-2.5 py-1 text-xs font-medium hover:border-accent">Download</button>
          </div>
        ) : busy ? (
          <span className="flex items-center gap-2 text-xs text-muted"><Spinner /> Takes ~30s</span>
        ) : (
          <button type="button" onClick={generate} className="rounded bg-foreground px-3 py-1 text-xs font-medium text-background">Generate</button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-xs" style={{ color: "var(--low-fg)" }}>{error}. <button type="button" className="underline" onClick={generate}>Retry</button></p>}
      {res && <div className="mt-3 rounded border border-border bg-white p-3"><Markdown text={res.contentMd} /></div>}
    </div>
  );
}

export function Drafts({ slug, guideId, types }: { slug: string; guideId?: string; types: DraftType[] }) {
  if (!types.length) return <p className="text-sm text-muted">None.</p>;
  return <div className="space-y-2">{types.map((d) => <DraftRow key={d.id} slug={slug} guideId={guideId} d={d} />)}</div>;
}
