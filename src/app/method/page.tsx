import { ConfidencePill } from "@/components/ui";

export const metadata = { title: "How it works · AuthGuide" };

const rows: [string, string, string][] = [
  ["high", "High", "At least one official source states it, the quote was found verbatim in the fetched page, the source is fresh, and nothing contradicts it."],
  ["medium", "Medium", "Official evidence exists but the quote is a paraphrase, or the source is stale; or two independent community sources agree. Estimates (approval time, cost) cap here unless the provider states the number."],
  ["low", "Low", "Only one community source, only blogs or videos, or an inference with no quote."],
  ["unknown", "Unknown", "We looked and found nothing. The question is still shown, so you know it is open."],
];

export default function Method() {
  return (
    <article className="mx-auto max-w-2xl space-y-6 text-[15px]">
      <h1 className="text-3xl font-semibold tracking-tight">How AuthGuide decides what to believe</h1>
      <p>Anyone can ask a chatbot. AuthGuide shows why to believe each line: every claim lists its sources, its exact quotes, and a confidence level computed by code, never by the model.</p>

      <section><h2 className="mb-2 text-xl font-semibold">Source tiers</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Official:</b> the provider&apos;s docs, help center, policies, changelog. Source of truth for hard facts.</li>
          <li><b>Provider community:</b> forums run by the provider, often with staff answers.</li>
          <li><b>Dev community:</b> Stack Overflow, GitHub issues, Reddit, Hacker News. Real-world approval times and rejection reasons.</li>
          <li><b>Other:</b> blogs and videos. Leads only; they can never raise confidence above Low alone.</li>
        </ul>
      </section>

      <section><h2 className="mb-2 text-xl font-semibold">Confidence levels</h2>
        <ul className="space-y-3">
          {rows.map(([k, label, text]) => (
            <li key={k} className="flex gap-3"><span className="mt-0.5 w-20 shrink-0"><ConfidencePill level={k} /></span><span><b className="sr-only">{label}: </b>{text}</span></li>
          ))}
        </ul>
        <p className="mt-3">A conflict between sources drops a claim one level and is flagged with a warning. Two or more independent community sources that agree with an official Medium claim raise it to High. A guide&apos;s headline confidence is the lowest among the claims it cites.</p>
      </section>

      <section><h2 className="mb-2 text-xl font-semibold">Quote verification</h2>
        <p>The model proposes evidence quotes. Code then checks each quote against the page text we fetched, ignoring whitespace, case and quote style. A check mark means the quote exists in the source. Evidence pointing at a page we never fetched is dropped.</p>
      </section>

      <section><h2 className="mb-2 text-xl font-semibold">What “Tested” means</h2>
        <p>The Tested badge appears only when a person or agent actually performed the step (for example, creating the app in the provider&apos;s console). It is separate from confidence and rare in v1.</p>
      </section>

      <section><h2 className="mb-2 text-xl font-semibold">Limitations</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Docs change. Check the “last researched” date and follow the source links for anything critical.</li>
          <li>Approval times and costs are estimates unless the provider states them.</li>
          <li>The agent drafts materials and checklists. It does not log into provider consoles or submit anything for you.</li>
          <li>Obscure apps may produce mostly Low or Unknown results. That is the honest answer.</li>
        </ul>
      </section>
    </article>
  );
}
