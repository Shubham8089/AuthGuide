import { AlertTriangle, Check, Clock, Cloud } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const OWNER = {
  You: "bg-blue-50 text-blue-700",
  Agent: "bg-violet-50 text-violet-700",
  Provider: "bg-amber-50 text-amber-700",
} as const;

function Step({ n, title, meta, owner, last }: { n: number; title: string; meta: string; owner: keyof typeof OWNER; last?: boolean }) {
  return (
    <li className="relative flex gap-3 pb-3">
      {!last && <span className="absolute bottom-0.5 left-[11px] top-6 w-px bg-border" />}
      <span className="z-10 grid size-6 shrink-0 place-items-center rounded-full border border-border bg-background text-[11px] font-semibold text-muted-foreground">{n}</span>
      <div className="flex min-w-0 flex-1 items-start justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <p className="text-[13.5px] font-medium leading-snug">{title}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" aria-hidden />{meta}</p>
        </div>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-medium ${OWNER[owner]}`}>{owner}</span>
      </div>
    </li>
  );
}

/** Static, decorative example of a guide. Not live data. */
export function GuideMockup() {
  return (
    <div aria-hidden="true" className="relative select-none rounded-xl border border-border bg-card p-4 shadow-[0_12px_32px_-8px_rgba(20,20,20,0.12),0_2px_6px_rgba(20,20,20,0.05)] sm:p-[18px]">
      <span className="absolute -top-2.5 right-4 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Example</span>
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid size-[30px] place-items-center rounded-[7px] border border-border bg-muted"><Cloud className="size-4" /></span>
        <span className="text-base font-semibold tracking-tight">Google Drive</span>
        <Badge variant="outline" className="font-normal text-muted-foreground">Cloud Storage</Badge>
        <Badge variant="high" className="ml-auto gap-1.5"><span className="size-1.5 rounded-full bg-current" />High confidence</Badge>
      </div>
      <ul className="my-3.5 flex flex-wrap gap-1.5">
        {["OAuth", "Sandbox", "Review required"].map((l) => (
          <li key={l} className="rounded-md border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">{l}: <b className="font-medium text-foreground">Yes</b></li>
        ))}
      </ul>
      <ol>
        <Step n={1} title="Create project and enable Drive API" meta="~10 min" owner="You" />
        <Step n={2} title="Configure consent screen and scopes" meta="~5 min" owner="You" />
        <li className="mb-3 ml-9 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[12.5px] leading-snug text-red-900">
          <AlertTriangle className="mt-px size-3.5 shrink-0" /><span><b className="font-semibold">Blocker:</b> Testing-mode refresh tokens expire in 7 days</span>
        </li>
        <Step n={3} title="Draft scope justification and demo script" meta="~2 min" owner="Agent" />
        <Step n={4} title="Submit app for verification" meta="Wait: several days" owner="Provider" last />
      </ol>
      <div className="mt-1 flex items-center gap-3 text-[13.5px] font-medium text-green-700">
        <span className="grid size-6 place-items-center rounded-full border border-green-200 bg-green-50"><Check className="size-3.5" /></span>
        Done: production tokens issued
      </div>
    </div>
  );
}
