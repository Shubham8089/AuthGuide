"use client";
import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";

/** Mobile-only floating pill: jumps to the Tailor form and opens it. Hidden while the form is on screen. */
export function FloatingTailor() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = document.getElementById("tailor");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setHidden(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <a
      href="#tailor"
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      onClick={(e) => {
        const el = document.getElementById("tailor");
        if (!el) return;
        e.preventDefault();
        if (el instanceof HTMLDetailsElement) el.open = true;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      style={{ bottom: "max(1rem, env(safe-area-inset-bottom))", right: "max(1rem, env(safe-area-inset-right))" }}
      className={`fixed z-20 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow-md transition-all hover:bg-primary/90 lg:hidden ${hidden ? "pointer-events-none translate-y-2 opacity-0" : ""}`}
    >
      <SlidersHorizontal className="size-4" aria-hidden />Tailor guide
    </a>
  );
}
