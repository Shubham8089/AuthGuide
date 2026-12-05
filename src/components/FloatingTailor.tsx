"use client";
import { SlidersHorizontal } from "lucide-react";

/** Mobile-only floating button: jumps to the Tailor form and opens it. */
export function FloatingTailor() {
  return (
    <a
      href="#tailor"
      onClick={(e) => {
        const el = document.getElementById("tailor");
        if (!el) return;
        e.preventDefault();
        if (el instanceof HTMLDetailsElement) el.open = true;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      className="fixed bottom-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-md transition-colors hover:bg-primary/90 lg:hidden"
    >
      <SlidersHorizontal className="size-4" aria-hidden />Tailor guide
    </a>
  );
}
