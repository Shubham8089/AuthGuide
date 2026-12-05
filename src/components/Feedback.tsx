"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { flagLabel, summaryText, NOTE_MAX, type Answer, type FeedbackAggregate, type Bucket } from "@/lib/feedback";

const SID_KEY = "ag_sid";
function sessionId(): string {
  try {
    let id = localStorage.getItem(SID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(SID_KEY, id);
    }
    return id;
  } catch {
    return `anon-${Math.random().toString(36).slice(2, 12)}`;
  }
}

// One shared fetch per slug; null means unavailable (503 or network), controls hide.
const cache = new Map<string, Promise<FeedbackAggregate | null>>();
let disabled = false;
const listeners = new Set<() => void>();
function disable() { disabled = true; listeners.forEach((l) => l()); }
function load(slug: string) {
  let p = cache.get(slug);
  if (!p) {
    p = fetch(`/api/feedback?slug=${encodeURIComponent(slug)}`)
      .then((r) => { if (r.status === 503) { disable(); return null; } return r.ok ? (r.json() as Promise<FeedbackAggregate>) : null; })
      .catch(() => null);
    cache.set(slug, p);
  }
  return p;
}

const LABEL: Record<Answer, string> = { yes: "Yes", somewhat: "Somewhat", no: "No" };

export function Feedback({ slug, guideId, stepOrder, label = "Did this work?" }: { slug: string; guideId?: string; stepOrder?: number; label?: string }) {
  const [off, setOff] = useState(disabled);
  const [agg, setAgg] = useState<Bucket | null>(null);
  const [picked, setPicked] = useState<Answer | null>(null);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [thanks, setThanks] = useState(false);
  const storeKey = `ag_fb:${slug}:${stepOrder ?? "all"}`;

  useEffect(() => {
    const l = () => setOff(true);
    listeners.add(l);
    try { const v = localStorage.getItem(storeKey); if (v) { setPicked(v as Answer); setThanks(true); } } catch {}
    load(slug).then((a) => a && setAgg(stepOrder === undefined ? a.overall : a.steps[String(stepOrder)] ?? null));
    return () => { listeners.delete(l); };
  }, [slug, stepOrder, storeKey]);

  async function send(answer: Answer, n?: string) {
    setPicked(answer); setThanks(true); setAsking(false);
    try { localStorage.setItem(storeKey, answer); } catch {}
    try {
      const r = await fetch("/api/feedback", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, guideId, stepOrder, answer, note: n || undefined, sessionId: sessionId() }),
      });
      if (r.status === 503) disable();
    } catch {}
  }
  function pick(a: Answer) {
    if (a === "yes") return void send(a);
    setPicked(a); setAsking(true); setThanks(false);
    void send(a); // record the tap now; the note is an optional follow-up
  }

  if (off) return null;
  const flag = agg ? flagLabel(agg.flag) : null;
  const summary = agg ? summaryText(agg) : null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
      <span className="mr-1">{label}</span>
      {(["yes", "somewhat", "no"] as Answer[]).map((a) => (
        <Button key={a} type="button" size="sm" variant={picked === a ? "default" : "outline"} onClick={() => pick(a)} aria-pressed={picked === a} className="px-2.5">
          {LABEL[a]}
        </Button>
      ))}
      {thanks && !asking && <span>Thanks for the feedback.</span>}
      {summary && <span>{summary}</span>}
      {flag && <Badge variant="outline">{flag}</Badge>}
      {asking && (
        <form className={cn("flex w-full items-center gap-1.5")} onSubmit={(e) => { e.preventDefault(); void send(picked!, note.trim()); }}>
          <Input value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="What went wrong? Optional"
            className="h-9 min-w-0 flex-1 px-2 text-xs md:text-xs max-sm:h-11" />
          <Button type="submit" size="sm" variant="outline" >Send</Button>
        </form>
      )}
    </div>
  );
}
