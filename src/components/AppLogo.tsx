"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { logoDomain, logoDomainFor, logoUrl, monogram } from "@/lib/site";

/**
 * App logo from logo.dev with a monogram fallback. Falls back when the token is missing,
 * the domain cannot be derived, or the image fails to load (fallback=404).
 */
export function AppLogo({
  name, slug, website, domain, size = 32, className,
}: { name: string; slug?: string | null; website?: string | null; domain?: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const d = domain ?? logoDomainFor(slug, website);
  const src = logoUrl(d, process.env.NEXT_PUBLIC_LOGO_DEV_TOKEN, 128);
  const box = { width: size, height: size };
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src} alt={`${name} logo`} width={size} height={size} loading="lazy" decoding="async"
        referrerPolicy="origin" onError={() => setFailed(true)} style={box}
        className={cn("shrink-0 rounded-md border border-border bg-white object-contain", className)}
      />
    );
  }
  const m = monogram(name);
  return (
    <span
      role="img" aria-label={`${name} logo`} style={{ ...box, background: m.bg, color: m.fg, fontSize: Math.round(size * 0.46) }}
      className={cn("grid shrink-0 select-none place-items-center rounded-md border border-black/5 font-semibold leading-none", className)}
    >
      {m.letter}
    </span>
  );
}
