# Verification report

Generated from live data on 2026-12-05. Do not edit by hand; re-run pnpm verify-report.

## Summary

| App | Claims | High | Quotes verified | Tested |
|---|---|---|---|---|
| Attio | 87 | 85% | 133/135 | 2 |
| Google Drive | 61 | 98% | 118/119 | 2 |
| Jira | 65 | 98% | 135/136 | 2 |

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
- Google Drive `tested.authorize_endpoint` (2026-12-05): Tested 2026-12-05: authorize endpoint login/consent page (HTTP 302).
- Google Drive `tested.oauth_metadata` (2026-12-05): Tested 2026-12-05: /.well-known/oauth-authorization-server returned OAuth metadata (HTTP 200).
- Jira `tested.authorize_endpoint` (2026-12-05): Tested 2026-12-05: authorize endpoint login/consent page (HTTP 302).
- Jira `tested.oauth_metadata` (2026-12-05): Tested 2026-12-05: /.well-known/oauth-authorization-server returned OAuth metadata (HTTP 200).

## Known gaps

- Community sites (Reddit, Quora, some forums) are often unreachable from the host.
- Sandbox and free sign-up answers depend on how the docs word them.
- Fees and approval times are often unpublished; estimates cap at Medium.
- Tested comes only from safe probes and user feedback, not full setup runs.

Unknowns the guides state:

- Attio: Official full scope list and tiers; Official access token lifetime; Sandbox or test workspace availability; Install cap for published apps; Known rejection reasons beyond code review rules; Fees for publishing
- Google Drive: User cap for unverified apps not found; OAuth verification wait time not found; Security assessment cost not found; Full verification requirements page not extracted; API key support for Drive not stated
- Jira: Fees for OAuth access or approval not found; Rate limits not found; Access token lifetime not found; Install or user caps not found; API key support not found; Free tier not found; Build effort not stated
