# Verification report

Generated from live data on 2026-12-05. Do not edit by hand; re-run pnpm verify-report.

## Summary

| App | Claims | High | Quotes verified | Tested |
|---|---|---|---|---|
| Attio | 87 | 85% | 133/135 | 2 |
| Calendly | 67 | 96% | 118/118 | 1 |
| Google Drive | 70 | 97% | 137/139 | 2 |
| Jira | 65 | 98% | 135/136 | 2 |
| LinkedIn | 9 | 89% | 14/15 | 0 |
| Microsoft Teams | 26 | 69% | 36/36 | 0 |
| Pactbase | 43 | 84% | 77/77 | 0 |
| Slack | 25 | 64% | 39/42 | 2 |
| Tray | 81 | 99% | 103/104 | 0 |
| Visual Studio | 37 | 84% | 58/58 | 0 |

## Manual checks

### Confirmed (8)

- Attio `auth_methods.token_levels` (manual_doc_check, 2026-12-05): Workspace vs user token levels; only OAuth tokens can be user-level. docs.attio.com/rest-api/guides/authentication
- Attio `limits.unpublished_install_cap` (manual_doc_check, 2026-12-05): Unpublished app installable in up to 25 workspaces. docs.attio.com/rest-api/guides/authentication
- Attio `timeline.approval_wait` (manual_doc_check, 2026-12-05): Attio aims to complete all reviews within 1 week. docs.attio.com/share/publishing-to-the-app-store
- Jira `gotchas.private_by_default` (manual_doc_check, 2026-12-05): Live page says 3LO apps are private by default. developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/
- Jira `limits.refresh_tokens` (manual_doc_check, 2026-12-05): Rotating refresh tokens issue new limited-life token per use; 90-day inactivity expiry. developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/
- Jira `limits.scope_count` (manual_doc_check, 2026-12-05): Recommends fewer than 50 scopes per app. developer.atlassian.com/cloud/jira/platform/scopes-for-oauth-2-3LO-and-forge-apps/
- Jira `review.required_for_public` (manual_doc_check, 2026-12-05): Unapproved integrations warn users app not yet reviewed by Atlassian. developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/
- Jira `scopes.classic` (manual_doc_check, 2026-12-05): Jira Software scopes page: classic scopes unsupported, use granular. developer.atlassian.com/cloud/jira/software/scopes-for-oauth-2-3LO-and-forge-apps/

### Corrected (0)

None.

### Could not verify (0)

None.

## Tested probes

- Attio `tested.authorize_endpoint` (2026-12-05): Tested 2026-12-05: authorize endpoint login/consent page (HTTP 200).
- Attio `tested.oauth_metadata` (2026-12-05): Tested 2026-12-05: /.well-known/oauth-authorization-server returned OAuth metadata (HTTP 200).
- Calendly `tested.authorize_endpoint` (2026-12-05): Tested 2026-12-05: authorize endpoint login/consent page (HTTP 301).
- Google Drive `tested.authorize_endpoint` (2026-12-05): Tested 2026-12-05: authorize endpoint login/consent page (HTTP 302).
- Google Drive `tested.oauth_metadata` (2026-12-05): Tested 2026-12-05: OAuth metadata found (HTTP 200).
- Jira `tested.authorize_endpoint` (2026-12-05): Tested 2026-12-05: authorize endpoint login/consent page (HTTP 302).
- Jira `tested.oauth_metadata` (2026-12-05): Tested 2026-12-05: /.well-known/oauth-authorization-server returned OAuth metadata (HTTP 200).
- Slack `tested.authorize_endpoint` (2026-12-05): Tested 2026-12-05: authorize endpoint not found (HTTP 404).
- Slack `tested.openid_config` (2026-12-05): Tested 2026-12-05: OpenID configuration found (HTTP 200).

## Known gaps

- Community sites (Reddit, Quora, some forums) are often unreachable from the host.
- Sandbox and free sign-up answers depend on how the docs word them.
- Fees and approval times are often unpublished; estimates cap at Medium.
- Tested comes only from safe probes and user feedback, not full setup runs.

Unknowns the guides state:

- Attio: Official full scope list and tiers; Official access token lifetime; Sandbox or test workspace availability; Install cap for published apps; Known rejection reasons beyond code review rules; Fees for publishing
- Calendly: Whether Calendly reviews OAuth apps before going live; Approval wait time not stated; Developer fees not stated; User or install caps not stated; Access token lifetime value not stated; Privacy policy or security assessment requirements not stated; Known rejection reasons not found
- Google Drive: OAuth verification wait time not stated; User caps for testing or unverified apps not found; Security assessment cost not stated; Community rejection reports could not be fetched; Drive API key use for public files unstated
- Jira: Fees for OAuth access or approval not found; Rate limits not found; Access token lifetime not found; Install or user caps not found; API key support not found; Free tier not found; Build effort not stated
- LinkedIn: Official LinkedIn OAuth support not confirmed in sources; App registration location not found; Scopes and tiers not found; Review requirement and wait time not found; Cost not found; Rate limits and token lifetime not found; Privacy policy or domain requirements not found; Sandbox and API key options not found; Rejection reasons not found
- Microsoft Teams: Where and how to register the Entra app; Scopes or permissions needed; Whether review is required to publish; Approval wait time; Sandbox or test tenant availability; Token lifetime and refresh rules; Rate limits; Privacy policy, domain or video requirements; Known rejection reasons
- Pactbase: We found no OAuth docs for the API; Sandbox or test mode: none found in docs; Cost beyond the free start: none found; Whether any review is needed to go live: unknown; Install or user caps: none found; Refresh token behavior: not applicable or unstated
- Slack: Whether review is required to go public; Approval wait time; Developer fees for API access; Install or user caps; Token lifetime and refresh rules; API rate limits; Privacy policy, domain or video requirements; Known rejection reasons; Tutorial may be outdated; confirm current OAuth endpoints; Sandbox or test workspace availability
- Tray: Tray's own approval wait; Full scope list or tiers; Fee for OAuth approval; Install or user caps; Numeric rate limits; Privacy policy, logo or video requirements; Known rejection reasons; Self-serve signup without sales
- Visual Studio: Whether review is required to go live; Approval wait time; Developer fees for OAuth or API access; Install or user caps; Azure DevOps token lifetime; Rate limits; Rejection reasons; Official Azure DevOps OAuth registration docs
