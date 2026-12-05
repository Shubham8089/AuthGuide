import { ProcessFlow } from "@/components/Flow";
import { ConfidencePill } from "@/components/ui";

export const metadata = {
  title: "Method",
  description: "How AuthGuide researches a provider, checks every quote against the source page and scores confidence in code.",
  alternates: { canonical: "/method" },
};

const rules: [string, string][] = [
  ["high", "Official source + verified exact quote + fresh + no conflict."],
  ["medium", "Official but paraphrased or stale; or an estimate; or 2+ independent community sources."],
  ["low", "Single community source, or inference."],
  ["unknown", "Nothing found."],
];

export default function Method() {
  return (
    <article className="mx-auto max-w-2xl space-y-10 text-[15px]">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Method</h1>
        <p className="mt-2 text-base text-muted-foreground">How a guide is researched, checked and scored.</p>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold tracking-tight">Flow</h2>
        <ProcessFlow />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold tracking-tight">Confidence</h2>
        <p className="mb-3 text-sm text-muted-foreground">Computed by code, not the model.</p>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rules.map(([k, text]) => (
            <li key={k} className="flex items-start gap-3 px-4 py-3">
              <span className="w-24 shrink-0"><ConfidencePill level={k} /></span><span>{text}</span>
            </li>
          ))}
          <li className="flex items-start gap-3 px-4 py-3">
            <span className="w-24 shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">Guide</span>
            <span>Score = High claims + half of Medium claims. <b>High</b> at 80%+, <b>Low</b> at 40% or less, else <b>Medium</b>.</span>
          </li>
          <li className="flex items-start gap-3 px-4 py-3">
            <span className="w-24 shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">Tested</span>
            <span>Separate badge. Someone did the step.</span>
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold tracking-tight">Sources</h2>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
          <li><b>Official:</b> provider docs and policies.</li>
          <li><b>Provider forum:</b> staff answers.</li>
          <li><b>Community:</b> Stack Overflow, GitHub, Reddit.</li>
          <li><b>Other:</b> blogs, videos. Leads only.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold tracking-tight">Limits</h2>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
          <li>Docs change. Check the research date.</li>
          <li>Times and costs are estimates.</li>
          <li>Agent drafts. You submit.</li>
        </ul>
      </section>
    </article>
  );
}
