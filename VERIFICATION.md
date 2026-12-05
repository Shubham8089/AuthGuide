# Verification report

> Pre-generated snapshot. Run `pnpm verify-report -- --base <url>` to replace it with a report generated from live data.

Run date: 2026-12-05 · Live app: https://authguide.vercel.app

## 1. Attio guide vs. official docs (manual check)

| Fact (from docs.attio.com) | In guide? | Confidence |
|---|---|---|
| Unpublished app installs in up to 25 workspaces | Yes (`limits.unpublished_install_cap`) | High |
| Store review aims for 1 week | Yes (`timeline.approval_wait`) | High |
| Workspace vs user-level tokens; user-level needs PKCE | Yes | High |
| Webhook endpoints accept workspace-level tokens only | Yes | High |
| Refresh-token behavior is not documented | Yes, marked Low/Medium and listed as unknown | Low |

Result: all five match. The first run missed the 25-workspace cap because the page was not among the 10 fetched. A later run found it. Page selection is the main recall risk.

## 2. Unknown app (Pactbase, `pactbase.in`)

- Name-only search found nothing. The agent had no facts.
- With the website given, it found `docs.pactbase.in`, saw API keys only, and answered "No OAuth app needed; use an API key" (OAuth: No, API key: Yes; all claims High).

## 3. Automated checks

- 189 unit tests pass: quote verification, confidence rules, SSRF guard, rate limit, quick-fact downgrade, website normalization.
- Quote verification on live runs: 123/123 (Attio), 127/127 (Jira), 116/117 (Google Drive), 41/41 (LinkedIn), 83/83 (Pactbase). Unverified quotes are dropped.
- Pipeline degrades honestly: no facts gives difficulty `unknown`, with no invented claims.

## 4. Known gaps

- Community sources: Reddit, Quora and some forums were unreachable from the host; most guides rely on official docs (GitHub threads worked).
- Sandbox and free sign-up are often `Unknown`; the app does not guess.
- Approval times and costs are mostly unpublished; estimates cap at Medium.
- Only claims marked **Tested** were performed; none are tested in v1.
- Jira, Google Drive and LinkedIn were not hand-checked line by line.
