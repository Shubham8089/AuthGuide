"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Section that is closed by default on mobile (<768px) and open on desktop. Opens itself when the URL hash targets something inside. */
export function CollapsibleSection({ title, count, children, id }: { title: string; count?: number; children: ReactNode; id?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!window.matchMedia("(min-width: 768px)").matches) el.open = false;
    const openForHash = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (h && (el.id === h || el.querySelector(`[id="${CSS.escape(h)}"]`))) {
        el.open = true;
        requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: "center" }));
      }
    };
    openForHash();
    window.addEventListener("hashchange", openForHash);
    return () => window.removeEventListener("hashchange", openForHash);
  }, []);
  return (
    <section id={id} className="mt-6 md:mt-8">
      <details ref={ref} open className="group">
        <summary className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 md:border-0 md:bg-transparent md:p-0">
          <h2 className="text-lg font-semibold tracking-tight">{title}{count !== undefined && <span className="ml-2 text-sm font-normal text-muted">{count}</span>}</h2>
          <span aria-hidden className="text-muted transition-transform group-open:rotate-180">▾</span>
        </summary>
        {children}
      </details>
    </section>
  );
}
