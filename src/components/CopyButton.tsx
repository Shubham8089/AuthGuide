"use client";
import { useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button" variant="outline" size="sm" className={className}
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch {}
      }}
    >
      {done ? <Check aria-hidden /> : <Copy aria-hidden />}{done ? "Copied" : label}
    </Button>
  );
}

export function CopyLinkButton() {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button" variant="outline" size="sm"
      onClick={async () => {
        try { await navigator.clipboard.writeText(window.location.href); setDone(true); setTimeout(() => setDone(false), 1500); } catch {}
      }}
    >
      {done ? <Check aria-hidden /> : <Link2 aria-hidden />}{done ? "Link copied" : "Copy link"}
    </Button>
  );
}
