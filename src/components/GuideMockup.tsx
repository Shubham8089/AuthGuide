import { AlertTriangle, Check } from "lucide-react";

const OWNER = {
  You: "bg-blue-50 text-blue-700",
  Agent: "bg-violet-50 text-violet-700",
  Provider: "bg-amber-50 text-amber-700",
} as const;

function Bar({ w, className = "" }: { w: string; className?: string }) {
  return <span className={`block h-2 rounded-full bg-muted-foreground/15 ${className}`} style={{ width: w }} />;
}

function Step({ n, w, owner }: { n: number; w: string; owner: keyof typeof OWNER }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="grid size-5 shrink-0 place-items-center rounded-full border border-border bg-background text-[10px] font-semibold text-muted-foreground">{n}</span>
      <div className="min-w-0 flex-1 space-y-1.5"><Bar w={w} className="h-2.5 bg-muted-foreground/20" /><Bar w="46%" className="h-1.5" /></div>
      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-medium ${OWNER[owner]}`}>{owner}</span>
    </li>
  );
}

/** Static wireframe illustration of a guide. Not live data. */
export function GuideMockup() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-sm select-none rounded-xl border border-border bg-muted/50 p-4 max-[359px]:hidden sm:p-5 lg:max-w-none">
      <span className="absolute -top-2.5 right-4 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Example</span>
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-muted-foreground/15 text-sm font-semibold text-muted-foreground">A</span>
        <div className="flex-1 space-y-1.5"><Bar w="45%" className="h-2.5 bg-muted-foreground/25" /><Bar w="28%" className="h-1.5" /></div>
      </div>
      <p className="mb-2.5 mt-4 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Steps</p>
      <ol className="space-y-3">
        <Step n={1} w="70%" owner="You" />
        <Step n={2} w="55%" owner="Agent" />
        <Step n={3} w="62%" owner="Provider" />
      </ol>
      <p className="mb-2 mt-4 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Blocker</p>
      <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2">
        <AlertTriangle className="size-3.5 shrink-0 text-red-700" />
        <span className="block h-2 w-3/5 rounded-full bg-red-300/70" />
      </div>
      <p className="mb-2 mt-4 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Done</p>
      <div className="flex items-center gap-2.5">
        <span className="grid size-5 place-items-center rounded-full border border-green-200 bg-green-50 text-green-700"><Check className="size-3" /></span>
        <Bar w="40%" className="bg-green-600/20" />
      </div>
    </div>
  );
}
