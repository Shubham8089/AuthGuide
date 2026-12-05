// Site-wide constants and logo helpers. No Node imports, safe in client components.

export const SITE_NAME = "AuthGuide";
export const SITE_TAGLINE = "Efficient way to build OAuth";
export const SITE_DESCRIPTION =
  "Exact steps, hidden blockers and faster alternatives for registering an OAuth app with any provider. Every claim is cited and rated.";
export const GITHUB_URL = "https://github.com/Shubham8089/authguide";

export function baseUrl(): string {
  const raw = process.env.APP_BASE_URL?.trim() || "https://authguide.vercel.app";
  return raw.replace(/\/+$/, "");
}

// ---------- logos ----------

const SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "ac", "edu"]);

/**
 * Better logo domain per app slug, for apps whose stored website is a vendor parent (Jira -> atlassian.com would give the
 * Atlassian mark; drive.google.com -> google.com gives Google's). Edit freely; unlisted slugs derive from the website.
 * Jira stays on atlassian.com: logo.dev serves one mark per registrable domain and jira.atlassian.com resolves to it too.
 */
export const LOGO_DOMAIN_OVERRIDES: Record<string, string> = {
  jira: "atlassian.com",
  "google-drive": "drive.google.com",
  "google-calendar": "calendar.google.com",
  slack: "slack.com",
  notion: "notion.so",
  hubspot: "hubspot.com",
  github: "github.com",
  linear: "linear.app",
  salesforce: "salesforce.com",
  linkedin: "linkedin.com",
  "microsoft-teams": "teams.microsoft.com",
  outlook: "outlook.com",
  "zoho-crm": "zoho.com",
};

/** Logo domain for an app: the slug override when present, else derived from its website. */
export function logoDomainFor(slug: string | null | undefined, website: string | null | undefined): string | null {
  return (slug && LOGO_DOMAIN_OVERRIDES[slug]) || logoDomain(website);
}

/** Registrable domain of a website or host ("https://www.docs.example.co.uk/x" -> "example.co.uk"). Null when unparseable. */
export function logoDomain(website: string | null | undefined): string | null {
  if (!website) return null;
  let host: string;
  try {
    host = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`).hostname;
  } catch {
    return null;
  }
  const parts = host.replace(/^www\./, "").toLowerCase().split(".").filter(Boolean);
  if (parts.length < 2) return null;
  if (parts.length === 2) return parts.join(".");
  const last = parts[parts.length - 1];
  const second = parts[parts.length - 2];
  if (last.length === 2 && SECOND_LEVEL.has(second)) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

export function logoUrl(domain: string | null, token: string | undefined, size = 128): string | null {
  if (!domain || !token) return null;
  return `https://img.logo.dev/${encodeURIComponent(domain)}?token=${encodeURIComponent(token)}&format=png&size=${size}&fallback=404`;
}

// Neutral tinted tiles: background, foreground. Deterministic per name.
const TILES: [string, string][] = [
  ["#eef0f4", "#3b4252"], ["#f1eee8", "#5a4a32"], ["#e9f1ee", "#2f5545"],
  ["#f0ecf4", "#4b3d63"], ["#f4ecec", "#613b3b"], ["#ebf0f5", "#33506b"],
  ["#f2f0e6", "#575230"], ["#ecf2f2", "#2f5558"],
];

export function monogram(name: string): { letter: string; bg: string; fg: string } {
  const n = name.trim() || "?";
  let h = 0;
  for (const ch of n.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = TILES[h % TILES.length];
  return { letter: n[0].toUpperCase(), bg, fg };
}

// ---------- text ----------

/** Plain-text clean-up for metadata and short headlines: no em/en dash clauses, collapsed whitespace. */
export function plain(s: string | null | undefined): string {
  return (s ?? "").replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").trim();
}

export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[,;:.\s]+$/, "") + "…";
}

/** One sentence per part, each ending with a period. */
export function sentence(s: string): string {
  const t = plain(s);
  return /[.!?]$/.test(t) ? t : t + ".";
}
