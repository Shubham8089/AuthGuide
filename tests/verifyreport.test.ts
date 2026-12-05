import { describe, it, expect } from "vitest";
import { renderReport, KNOWN_GAPS, type VerificationData } from "../scripts/verify-report";

const data: VerificationData = {
  generatedAt: "2026-12-05T10:00:00.000Z",
  apps: [
    {
      slug: "jira", name: "Jira", researchedAt: "2026-12-01T00:00:00Z", overallConfidence: "medium",
      claims: { total: 4, high: 1, medium: 2, low: 1, unknown: 0 },
      evidence: { verified: 5, total: 6 },
      tested: [], quickFacts: { oauth: "yes" }, paidRequirementClaims: 0, unknowns: ["Refresh token lifetime"],
    },
    {
      slug: "attio", name: "Attio", researchedAt: "2026-12-02T00:00:00Z", overallConfidence: "high",
      claims: { total: 10, high: 8, medium: 2, low: 0, unknown: 0 },
      evidence: { verified: 12, total: 12 },
      tested: [{ key: "registration.authorize_endpoint", statement: "Authorize URL rejects unknown client.", date: "2026-12-02" }],
      quickFacts: { oauth: "yes", apiKey: "yes" }, paidRequirementClaims: 1, unknowns: [],
    },
  ],
  manualChecks: [
    { appSlug: "attio", claimKey: "timeline.approval_wait", method: "manual_doc_check", result: "corrected", note: "Docs say 1 week | not 2.", checkedAt: "2026-12-03T00:00:00Z" },
    { appSlug: "attio", claimKey: "limits.cap", method: "manual_doc_check", result: "confirmed", note: "Matches docs.", checkedAt: "2026-12-03T00:00:00Z" },
    { appSlug: "jira", claimKey: "review.required", method: "manual_doc_check", result: "unverifiable", note: null, checkedAt: "2026-12-04T00:00:00Z" },
  ],
};

describe("renderReport", () => {
  const out = renderReport(data);

  it("has header with date and regenerate hint", () => {
    expect(out).toContain("Generated from live data on 2026-12-05. Do not edit by hand; re-run pnpm verify-report");
  });
  it("is deterministic and independent of input order", () => {
    const shuffled = { ...data, apps: [...data.apps].reverse(), manualChecks: [...data.manualChecks].reverse() };
    expect(renderReport(shuffled)).toBe(out);
    expect(renderReport(data)).toBe(out);
  });
  it("summary rows show claims, % High, quotes, tested", () => {
    expect(out).toContain("| Attio | 10 | 80% | 12/12 | 1 |");
    expect(out).toContain("| Jira | 4 | 25% | 5/6 | 0 |");
    expect(out.indexOf("| Attio |")).toBeLessThan(out.indexOf("| Jira |"));
  });
  it("groups manual checks with notes and escapes pipes", () => {
    expect(out).toContain("### Confirmed (1)");
    expect(out).toContain("### Corrected (1)");
    expect(out).toContain("### Could not verify (1)");
    expect(out).toContain("Attio `timeline.approval_wait` (manual_doc_check, 2026-12-03): Docs say 1 week \\| not 2.");
    expect(out).toContain("Jira `review.required` (manual_doc_check, 2026-12-04)\n");
  });
  it("lists tested probes with dates and known gaps", () => {
    expect(out).toContain("- Attio `registration.authorize_endpoint` (2026-12-02): Authorize URL rejects unknown client.");
    for (const g of KNOWN_GAPS) expect(out).toContain(`- ${g}`);
    expect(out).toContain("- Jira: Refresh token lifetime");
  });
  it("handles empty data", () => {
    const e = renderReport({ generatedAt: "2026-12-05T00:00:00Z", apps: [], manualChecks: [] });
    expect(e).toContain("No researched apps yet.");
    expect(e).toContain("No manual checks recorded.");
    expect(e).toContain("No tested claims yet.");
  });
  it("shows n/a when an app has no claims", () => {
    const e = renderReport({
      ...data,
      apps: [{ ...data.apps[0], claims: { total: 0, high: 0, medium: 0, low: 0, unknown: 0 }, evidence: { verified: 0, total: 0 } }],
      manualChecks: [],
    });
    expect(e).toContain("| Jira | 0 | n/a | 0/0 | 0 |");
  });
});
