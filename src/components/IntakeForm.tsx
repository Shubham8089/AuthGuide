"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
      if (!res.ok) throw new Error(data?.error?.message ?? "Request failed");
      router.push(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="text-sm text-muted">All optional.</p>
      {questions.map((q) => {
        const sel = answers[q.id];
        return (
          <fieldset key={q.id}>
            <legend className="text-sm font-medium">{q.question.replaceAll("{App}", appName)}</legend>
            <p className="mb-1.5 text-xs text-muted">{q.why}</p>
            <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
              {q.options.map((o) => {
                const on = Array.isArray(sel) ? sel.includes(o.value) : sel === o.value;
                return (
                  <button key={o.value} type="button" aria-pressed={on} title={o.description} onClick={() => set(q, o.value)}
                    className={`rounded-lg border px-2 py-1 text-center text-xs leading-tight sm:rounded-full sm:px-3 sm:text-sm ${on ? "border-accent bg-accent text-white" : "border-border bg-white hover:border-accent"}`}>
                    {o.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      {error && <p role="alert" className="text-sm" style={{ color: "var(--low-fg)" }}>{error}</p>}
      <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 font-medium text-background disabled:opacity-70">
        {busy && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />}
        {busy ? "Tailoring… takes ~1 min" : "Tailor guide"}
      </button>
    </form>
  );
}
