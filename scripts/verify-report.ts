/**
 * Writes VERIFICATION.md from live data (GET /api/verification).
 *
 *   pnpm verify-report -- --base https://authguide.vercel.app
 *   curl -s https://authguide.vercel.app/api/verification | pnpm verify-report -- --stdin
 *   Options: --out <file> (default VERIFICATION.md)
 */
import { writeFileSync } from "node:fs";

export type QuickFactAnswer = "yes" | "no" | "unknown";
export interface VerificationApp {
  slug: string;
  name: string;
  researchedAt: string | null;
  overallConfidence: string | null;
  claims: { total: number; high: number; medium: number; low: number; unknown: number };
  evidence: { verified: number; total: number };
  tested: { key: string; statement: string; date: string | null }[];
  quickFacts: Record<string, QuickFactAnswer>;
  paidRequirementClaims: number;
  unknowns: string[];
}
export interface ManualCheck {
  appSlug: string;
  claimKey: string;
  method: string;
  result: "confirmed" | "corrected" | "unverifiable";
  note: string | null;
  checkedAt: string;
}
export interface VerificationData {
  generatedAt: string;
  apps: VerificationApp[];
  manualChecks: ManualCheck[];
}

export const KNOWN_GAPS = [
  "Community sites (Reddit, Quora, some forums) are often unreachable from the host.",
  "Sandbox and free sign-up answers depend on how the docs word them.",
  "Fees and approval times are often unpublished; estimates cap at Medium.",
  "Tested comes only from safe probes and user feedback, not full setup runs.",
];

const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "n/a");
const cell = (s: string | null | undefined) => (s ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : "n/a");
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const RESULT_TITLES: [ManualCheck["result"], string][] = [
  ["confirmed", "Confirmed"],
  ["corrected", "Corrected"],
  ["unverifiable", "Could not verify"],
];

/** Pure and deterministic: same data, same output. */
export function renderReport(data: VerificationData): string {
  const apps = [...data.apps].sort((a, b) => byStr(a.slug, b.slug));
  const names = new Map(apps.map((a) => [a.slug, a.name]));
  const L: string[] = [];
  L.push("# Verification report", "");
  L.push(
    `Generated from live data on ${day(data.generatedAt)}. Do not edit by hand; re-run pnpm verify-report.`,
    "",
  );

  L.push("## Summary", "");
  if (apps.length === 0) {
    L.push("No researched apps yet.", "");
  } else {
    L.push("| App | Claims | High | Quotes verified | Tested |", "|---|---|---|---|---|");
    for (const a of apps) {
      L.push(
        `| ${cell(a.name)} | ${a.claims.total} | ${pct(a.claims.high, a.claims.total)} | ${a.evidence.verified}/${a.evidence.total} | ${a.tested.length} |`,
      );
    }
    L.push("");
  }

  L.push("## Manual checks", "");
  const checks = [...data.manualChecks].sort(
    (a, b) => byStr(a.appSlug, b.appSlug) || byStr(a.claimKey, b.claimKey) || byStr(a.checkedAt, b.checkedAt),
  );
  if (checks.length === 0) {
    L.push("No manual checks recorded.", "");
  } else {
    for (const [result, title] of RESULT_TITLES) {
      const rows = checks.filter((c) => c.result === result);
      L.push(`### ${title} (${rows.length})`, "");
      if (rows.length === 0) L.push("None.", "");
      else {
        for (const c of rows) {
          const app = names.get(c.appSlug) ?? c.appSlug;
          L.push(`- ${app} \`${c.claimKey}\` (${c.method}, ${day(c.checkedAt)})${c.note ? `: ${cell(c.note)}` : ""}`);
        }
        L.push("");
      }
    }
  }

  L.push("## Tested probes", "");
  const tested = apps.flatMap((a) =>
    [...a.tested].sort((x, y) => byStr(x.key, y.key)).map((t) => ({ app: a.name, ...t })),
  );
  if (tested.length === 0) L.push("No tested claims yet.", "");
  else {
    for (const t of tested) L.push(`- ${cell(t.app)} \`${t.key}\` (${day(t.date)}): ${cell(t.statement)}`);
    L.push("");
  }

  L.push("## Known gaps", "");
  for (const g of KNOWN_GAPS) L.push(`- ${g}`);
  L.push("");
  const unk = apps.filter((a) => a.unknowns.length > 0);
  if (unk.length > 0) {
    L.push("Unknowns the guides state:", "");
    for (const a of unk) L.push(`- ${cell(a.name)}: ${a.unknowns.map(cell).join("; ")}`);
    L.push("");
  }
  return L.join("\n");
}

function parseArgs(argv: string[]) {
  const o: { stdin: boolean; base?: string; out: string } = { stdin: false, out: "VERIFICATION.md" };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--stdin") o.stdin = true;
    else if (argv[i] === "--base") o.base = argv[++i];
    else if (argv[i] === "--out") o.out = argv[++i];
  }
  return o;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  let data: VerificationData;
  if (o.stdin) data = JSON.parse(await readStdin());
  else if (o.base) {
    const res = await fetch(`${o.base.replace(/\/+$/, "")}/api/verification`);
    if (!res.ok) throw new Error(`GET /api/verification failed: ${res.status}`);
    data = (await res.json()) as VerificationData;
  } else throw new Error("Usage: verify-report (--stdin | --base <url>) [--out file]");
  writeFileSync(o.out, renderReport(data));
  console.log(`Wrote ${o.out}`);
}

if (/verify-report\.[cm]?[jt]s$/.test(process.argv[1] ?? "")) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
