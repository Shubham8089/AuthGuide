"use client";
import type { z } from "zod";
import type { Artifact } from "@/lib/schema";
import { CopyButton } from "./CopyButton";
import { Markdown } from "./Markdown";

export function ArtifactBlock({ a }: { a: z.infer<typeof Artifact> }) {
  const download = () => {
    const url = URL.createObjectURL(new Blob([a.contentMd], { type: "text/markdown" }));
    const el = document.createElement("a");
    el.href = url; el.download = `${a.id}.md`; el.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div id={`artifact-${a.id}`} className="rounded-lg border border-border bg-card p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{a.title}</h3>
        <div className="flex gap-2">
          <CopyButton text={a.contentMd} />
          <button type="button" onClick={download} className="rounded border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-accent">Download .md</button>
        </div>
      </div>
      <Markdown text={a.contentMd} />
    </div>
  );
}
