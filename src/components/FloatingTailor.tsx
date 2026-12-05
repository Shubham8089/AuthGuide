"use client";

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
      className="fixed bottom-4 right-4 z-20 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-lg lg:hidden"
    >
      Tailor guide
    </a>
  );
}
