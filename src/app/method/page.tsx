import { ProcessFlow } from "@/components/Flow";
import { ConfidencePill } from "@/components/ui";

export const metadata = { title: "Method · AuthGuide" };

const rules: [string, string][] = [
  ["high", "Official source + verified exact quote + fresh + no conflict."],
  ["medium", "Official but paraphrased or stale; or an estimate; or 2+ independent community sources."],
  ["low", "Single community source, or inference."],
  ["unknown", "Nothing found."],
];

export default function Method() {
  return (
    <article className="mx-auto max-w-2xl space-y-8 text-[15px]">
      <h1 className="text-3xl font-semibold tracking-tight">Method</h1>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Flow</h2>
        <ProcessFlow />
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Confidence</h2>
        <p className="mb-3 text-sm text-muted">Computed by code, not the model.</p>
        <ul className="space-y-2">
          {rules.map(([k, text]) => (
            <li key={k} className="flex items-start gap-3">
              <span className="w-20 shrink-0"><ConfidencePill level={k} /></span><span>{text}</span>
            </li>
          ))}
          <li className="flex items-start gap-3">
            <span className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">Guide</span>
            <span><b>High</b> if 80%+ of cited claims are High and none Low. <b>Low</b> if any cited claim is Low and 25%+ are Low or Unknown. Else <b>Medium</b>.</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">Tested</span>
            <span>Separate badge. Someone did the step.</span>
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Sources</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Official:</b> provider docs and policies.</li>
          <li><b>Provider forum:</b> staff answers.</li>
          <li><b>Community:</b> Stack Overflow, GitHub, Reddit.</li>
          <li><b>Other:</b> blogs, videos. Leads only.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Limits</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Docs change. Check the date.</li>
          <li>Times and costs are estimates.</li>
          <li>Agent drafts. You submit.</li>
        </ul>
      </section>
    </article>
  );
}
