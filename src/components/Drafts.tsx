"use client";
import DOMPurify from "dompurify";
import { useEffect, useMemo, useState } from "react";
import { CopyButton } from "./CopyButton";
import { renderDraftHtml } from "./draft-render";

export type DraftType = { id: string; title: string };
export type ClaimInfo = Record<string, string>; // claim key -> statement
type Result = { id: string; title: string; contentMd: string; cached: boolean };

const sanitize = (html: string) => DOMPurify.sanitize(html, { ADD_ATTR: ["target"], ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#)/i });

function DraftBody({ md, claims, id }: { md: string; claims: ClaimInfo; id: string }) {
  const { html, keys } = useMemo(() => renderDraftHtml(md, sanitize, `fn-${id}`), [md, id]);
  return (
    <div className="mt-3 rounded border border-border bg-white p-3">
      <div className="md-body" dangerouslySetInnerHTML={{ __html: html }} />
      {keys.length > 0 && (
        <div className="mt-3 border-t border-border pt-2">
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted">Sources</h4>
          <ol className="mt-1 space-y-1 text-xs">
            {keys.map((k, i) => (
              <li key={k} id={`fn-${id}-${i + 1}`} className="flex gap-2 scroll-mt-4">
                <span className="fn-chip-static">{i + 1}</span>
                <span className="min-w-0"><span className="text-muted">{claims[k] ?? "Claim"}</span> <a className="underline" href={`#claim-${k}`}>view claim</a></span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function Spinner() {
  return <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-accent" aria-hidden />;
}

function DraftRow({ slug, guideId, d, claims }: { slug: string; guideId?: string; d: DraftType; claims: ClaimInfo }) {
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  // Don't promise "~30s" until the request has outlived a cache hit.
  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(t);
  }, [busy]);

  async function generate() {
    setBusy(true); setError(null);
    const t0 = Date.now();
    try {
      const r = await fetch("/api/draft", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, ...(guideId ? { guideId } : {}), artifactId: d.id }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error?.message ?? "Failed");
      setRes({ ...(data.artifact as Omit<Result, "cached">), cached: data.cached === true || Date.now() - t0 < 2000 });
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
          <div className="flex items-center gap-2">
            {res.cached && <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">Cached</span>}
            <CopyButton text={res.contentMd} />
            <button type="button" onClick={download} className="rounded border border-border bg-white px-2.5 py-1 text-xs font-medium hover:border-accent">Download</button>
          </div>
        ) : busy ? (
          <span className="flex items-center gap-2 text-xs text-muted"><Spinner /> {slow ? "Takes ~30s" : "Checking cache…"}</span>
        ) : (
          <button type="button" onClick={generate} className="rounded bg-foreground px-3 py-1 text-xs font-medium text-background">Generate</button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-xs" style={{ color: "var(--low-fg)" }}>{error}. <button type="button" className="underline" onClick={generate}>Retry</button></p>}
      {res && <DraftBody md={res.contentMd} claims={claims} id={d.id} />}
    </div>
  );
}

export function Drafts({ slug, guideId, types, claims = {} }: { slug: string; guideId?: string; types: DraftType[]; claims?: ClaimInfo }) {
  if (!types.length) return <p className="text-sm text-muted">None.</p>;
  return <div className="space-y-2">{types.map((d) => <DraftRow key={d.id} slug={slug} guideId={guideId} d={d} claims={claims} />)}</div>;
}
