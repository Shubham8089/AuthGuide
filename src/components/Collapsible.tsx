"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

/** Section that is closed by default on mobile (<768px) and open on desktop. Opens itself when the URL hash targets something inside. */
export function CollapsibleSection({ title, count, children, id }: { title: string; count?: number; children: ReactNode; id?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!window.matchMedia("(min-width: 768px)").matches) setOpen(false);
    const openForHash = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (h && (el.id === h || el.querySelector(`[id="${CSS.escape(h)}"]`))) {
        setOpen(true);
        requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: "center" })));
      }
    };
    openForHash();
    window.addEventListener("hashchange", openForHash);
    return () => window.removeEventListener("hashchange", openForHash);
  }, []);
  return (
    <section id={id} ref={ref} className="mt-6 md:mt-10">
      <Collapsible open={open} onOpenChange={setOpen} className="group">
        <CollapsibleTrigger className="mb-3 flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40 md:border-0 md:bg-transparent md:p-0">
          <h2 className="text-base font-semibold tracking-tight">{title}{count !== undefined && <span className="ml-2 text-sm font-normal text-muted-foreground">{count}</span>}</h2>
          <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        {/* forceMount keeps hash targets in the DOM while closed */}
        <CollapsibleContent forceMount className="data-[state=closed]:hidden">{children}</CollapsibleContent>
      </Collapsible>
    </section>
  );
}
