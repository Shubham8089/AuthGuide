"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CORE_QUESTIONS, type TIntakeAnswers, type TIntakeQuestion } from "./intake-schema";

export function IntakeForm({ slug, appName, followups }: { slug: string; appName: string; followups: TIntakeQuestion[] }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<TIntakeAnswers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const questions = [...CORE_QUESTIONS, ...followups.slice(0, 3)];

  function set(q: TIntakeQuestion, value: string) {
    setAnswers((prev) => {
      const next = { ...prev };
      if (q.type === "single") {
        if (next[q.id] === value) delete next[q.id]; else next[q.id] = value;
      } else {
        const cur = Array.isArray(next[q.id]) ? (next[q.id] as string[]) : [];
        const upd = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
        if (upd.length) next[q.id] = upd; else delete next[q.id];
      }
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/tailor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, intake: answers }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not tailor the guide. Try again.");
      router.push(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not tailor the guide. Try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="text-sm text-muted-foreground">Every question is optional. Skip any you are unsure about.</p>
      {questions.map((q) => {
        const sel = answers[q.id];
        return (
          <fieldset key={q.id}>
            <legend className="text-sm font-medium">{q.question.replaceAll("{App}", appName)}</legend>
            <p className="mb-2 text-xs text-muted-foreground">{q.why}</p>
            <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
              {q.options.map((o) => {
                const on = Array.isArray(sel) ? sel.includes(o.value) : sel === o.value;
                return (
                  <button key={o.value} type="button" aria-pressed={on} title={o.description} onClick={() => set(q, o.value)}
                    className={cn("rounded-md border px-2 py-1.5 max-sm:min-h-11 text-center text-xs leading-tight transition-colors sm:px-3 sm:text-sm", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted")}>
                    {o.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      {error && <p role="alert" className="text-sm" style={{ color: "var(--low-fg)" }}>{error}</p>}
      <Button type="submit" disabled={busy} className="w-full">
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        {busy ? "Tailoring. About 1 minute" : "Tailor guide"}
      </Button>
    </form>
  );
}
