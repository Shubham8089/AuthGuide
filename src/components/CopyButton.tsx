"use client";
import { useState } from "react";

export function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`rounded border border-border bg-white px-2.5 py-1 text-xs font-medium hover:border-accent ${className}`}
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch {}
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function CopyLinkButton() {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="rounded border border-border bg-white px-3 py-1.5 text-sm font-medium hover:border-accent"
      onClick={async () => {
        try { await navigator.clipboard.writeText(window.location.href); setDone(true); setTimeout(() => setDone(false), 1500); } catch {}
      }}
    >
      {done ? "Link copied" : "Copy link"}
    </button>
  );
}
