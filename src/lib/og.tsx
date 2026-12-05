import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SHIELD_PATH, CHECK_PATH } from "@/components/BrandMark";
import { logoDomainFor, logoUrl, monogram } from "@/lib/site";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

const INK = "#1f1f1e";
const MUTED = "#6e6e6a";
const BORDER = "#e7e7e3";

async function font(name: string): Promise<ArrayBuffer> {
  const b = await readFile(join(process.cwd(), "src/lib/og", name));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

async function fonts() {
  const [regular, semi] = await Promise.all([font("Geist-Regular.ttf"), font("Geist-SemiBold.ttf")]);
  return [
    { name: "Geist", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Geist", data: semi, weight: 600 as const, style: "normal" as const },
  ];
}

export function Mark({ size }: { size: number }) {
  return (
    <div style={{ width: size, height: size, background: INK, borderRadius: size * 0.25, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none" stroke="#fafaf9" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={SHIELD_PATH} />
        <path d={CHECK_PATH} />
      </svg>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#ffffff", padding: "56px 72px", fontFamily: "Geist", color: INK, borderTop: `8px solid ${INK}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Mark size={44} />
        <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: -0.5 }}>AuthGuide</div>
      </div>
      {children}
    </div>
  );
}

export async function siteImage(): Promise<ImageResponse> {
  return new ImageResponse(
    (
      <Frame>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", paddingBottom: 24 }}>
          <div style={{ fontSize: 88, fontWeight: 600, letterSpacing: -3.5, lineHeight: 1.02, maxWidth: 940 }}>Efficient way to build OAuth</div>
          <div style={{ fontSize: 34, color: MUTED, marginTop: 28, maxWidth: 860, lineHeight: 1.35 }}>
            The shortest path to a working setup: exact steps, hidden blockers and faster alternatives.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 24, color: MUTED }}>Every claim cited and rated.</div>
      </Frame>
    ),
    { ...OG_SIZE, fonts: await fonts() },
  );
}

const CONF: Record<string, { bg: string; fg: string; border: string; dot: string; label: string }> = {
  high: { bg: "#e8f5ec", fg: "#166534", border: "#cfe8d7", dot: "#22a05a", label: "High confidence" },
  medium: { bg: "#fdf3dc", fg: "#8a4b08", border: "#f5e3b3", dot: "#d99a0b", label: "Medium confidence" },
  low: { bg: "#fdeceb", fg: "#b42318", border: "#f8d3cf", dot: "#d9382c", label: "Low confidence" },
  unknown: { bg: "#f1f1ee", fg: "#54544f", border: "#e3e3de", dot: "#a8a8a1", label: "Confidence unknown" },
};
const EFFORT: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard", very_hard: "Very hard" };

async function logoData(slug: string | null | undefined, website: string | null): Promise<string | null> {
  const url = logoUrl(logoDomainFor(slug, website), process.env.NEXT_PUBLIC_LOGO_DEV_TOKEN, 256);
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
    return `data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

export type AppOg = { name: string; slug?: string | null; website: string | null; category: string | null; confidence: string | null; difficulty: string | null; approvalWait?: string | null };

function Pill({ bg, fg, border, dot, children }: { bg: string; fg: string; border: string; dot?: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, background: bg, color: fg, border: `2px solid ${border}`, borderRadius: 14, padding: "12px 26px", flexShrink: 0, fontSize: 28, fontWeight: 600 }}>
      {dot && <div style={{ width: 14, height: 14, borderRadius: 14, background: dot }} />}
      {children}
    </div>
  );
}

export async function appImage(a: AppOg): Promise<ImageResponse> {
  const logo = await logoData(a.slug, a.website);
  const m = monogram(a.name);
  const conf = CONF[a.confidence ?? "unknown"] ?? CONF.unknown;
  const effort = a.difficulty && EFFORT[a.difficulty] ? EFFORT[a.difficulty] : null;
  const effortTone = a.difficulty === "easy" ? CONF.high : a.difficulty === "medium" ? CONF.medium : a.difficulty ? CONF.low : CONF.unknown;
  const nameSize = a.name.length > 18 ? 84 : 112;
  return new ImageResponse(
    (
      <Frame>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} width={152} height={152} alt="" style={{ borderRadius: 28, border: `2px solid ${BORDER}`, background: "#ffffff", objectFit: "contain" }} />
            ) : (
              <div style={{ width: 152, height: 152, borderRadius: 28, background: m.bg, color: m.fg, border: `2px solid ${BORDER}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 84, fontWeight: 600 }}>{m.letter}</div>
            )}
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <div style={{ fontSize: nameSize, fontWeight: 600, letterSpacing: -4, lineHeight: 1.02 }}>{a.name}</div>
              <div style={{ fontSize: 36, color: MUTED, marginTop: 14 }}>{`OAuth setup guide${a.category ? ` · ${a.category}` : ""}`}</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 16, marginTop: 56 }}>
            <Pill {...conf} >{conf.label}</Pill>
            {effort && <Pill {...effortTone} dot={effortTone.dot}>{`Effort: ${effort}`}</Pill>}
          </div>
        </div>
      </Frame>
    ),
    { ...OG_SIZE, fonts: await fonts() },
  );
}
