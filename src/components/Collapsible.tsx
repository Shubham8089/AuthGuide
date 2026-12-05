"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

/**
 * Section that is closed by default everywhere. Opens itself when the URL hash targets something inside.
 * `lazy` skips rendering the children until the first open (keeps heavy sections out of the initial HTML);
 * pair it with `hashPrefix` so a hash like #claim-x still opens the section.
 */
export function CollapsibleSection({ title, count, children, id, lazy, hashPrefix }: { title: string; count?: number; children: ReactNode; id?: string; lazy?: boolean; hashPrefix?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const seen = useRef(false);
  if (open) seen.current = true;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const openForHash = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (h && (el.id === h || (hashPrefix && h.startsWith(hashPrefix)) || el.querySelector(`[id="${CSS.escape(h)}"]`))) {
        setOpen(true);
        // Lazy sections mount after the open commit: poll a few frames until the target exists.
        let tries = 0;
        const go = () => {
          const t = document.getElementById(h);
          if (t) t.scrollIntoView({ block: "center" });
          else if (tries++ < 30) requestAnimationFrame(go);
        };
        requestAnimationFrame(() => requestAnimationFrame(go));
      }
    };
    openForHash();
    // Re-clicking a link whose hash is already current fires no hashchange; handle the click too.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (a) setTimeout(openForHash, 0);
    };
    window.addEventListener("hashchange", openForHash);
    document.addEventListener("click", onClick);
    return () => { window.removeEventListener("hashchange", openForHash); document.removeEventListener("click", onClick); };
  }, [hashPrefix]);
  return (
    <section id={id} ref={ref} className="mt-6 md:mt-10">
      <Collapsible open={open} onOpenChange={setOpen} className="group">
        <CollapsibleTrigger className="mb-3 flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 min-h-11 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
          <h2 className="text-base font-semibold tracking-tight">{title}{count !== undefined && <span className="ml-2 text-sm font-normal text-muted-foreground">{count}</span>}</h2>
          <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        {/* forceMount keeps hash targets in the DOM while closed */}
        <CollapsibleContent forceMount className="data-[state=closed]:hidden">{(!lazy || seen.current) && children}</CollapsibleContent>
      </Collapsible>
    </section>
  );
}
