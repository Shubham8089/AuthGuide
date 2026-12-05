# AuthGuide

**Build OAuth for any app, faster.** A step-by-step setup and approval guide for every provider, with sources and a trust rating on each line.

[Live app](https://authguide.vercel.app) · [Verification report](./VERIFICATION.md) · [Build spec](./specs.md)

![Home](docs/screenshots/home.png)

![Guide](docs/screenshots/guide-desktop.png)

---

## Why this exists

You want users to "Connect Slack" or "Connect Drive" inside your product. That means your own OAuth app, and sometimes an approval you did not know existed. I hit three problems every time:

- **Too much information.** Docs are long. One provider takes ten tabs.
- **Scattered per tool.** Every provider has its own console, scopes, review gates and wait times. No single place.
- **Can I trust it? Has anyone tried?** Docs go stale, blogs conflict, and nobody says if it worked. You find the review gate in week three.

## What it solves, and for whom

For developers and technical founders building agents or SaaS integrations. PMs and security reviewers can read the shared link.

AuthGuide is a co-pilot for the OAuth journey:

- One guide per app: steps, who does what, time, blockers.
- Approval gates and wait times shown before you build.
- Faster alternatives with trade-offs: API key, sandbox, narrower scopes, private app, managed OAuth.
- Every claim sourced and rated.
- Tailored to your case in 30 seconds, with drafts for scope justification and demo script.

## How to use

1. Open a listed app, or type the app name and pick the right site from the dropdown. Suites resolve to the product page (Microsoft Teams, Zoho CRM).
2. Once selected, the AuthGuide agent works through every source:
   - finds the official docs and developer site
   - reads the docs and extracts facts with exact quotes
   - checks community threads: Stack Overflow, Reddit, GitHub, the provider's own forum
   - tests the OAuth endpoints with up to 3 safe public requests, no login
   - verifies every quote against the page text
   - rates confidence and effort
3. You get a detailed step-by-step guide.
4. Tailor it with a few questions, for example "Will you publish on the provider's marketplace?"

Live generation takes 1 to 4 minutes. Limit: 15 per visitor per day.

## What you get

- Verdict: effort, confidence, approval time, one clear recommendation.
- Quick facts: self-serve sign-up, free tier, sandbox, OAuth, API key, review required.
- Flowchart: steps with owner, wait time and blockers.
- Alternatives with trade-offs.
- Paid requirements, only when verified.
- What the agent can do and what only you can do. Unknowns stated plainly.
- Drafts on demand. Every claim with its source and quote.

## Why trust it

- **Official sources first.** Docs and developer pages come before anything else.
- **Community second.** Stack Overflow, Reddit, GitHub and the provider forum, up to 3 threads.
- **Trust rating from extraction.** Code scores each claim, not the model:
  - High: official source, exact quote found in the page, fresh, no conflict.
  - Medium: official but paraphrased or stale, or two community sources agree.
  - Low: a single community source, a blog, or an inference.
  - Unknown: nothing found. We say so.
- **Conflicts flagged.** When sources disagree, both sides show, so you don't loop.
- **Tested before you commit.** If the app exposes public OAuth endpoints (Jira, Google), we call them and mark the claim Tested with a date.
- **Checked by hand.** 8 manual checks against the docs, all confirmed. See [VERIFICATION.md](./VERIFICATION.md).
- **Guide score.** High claims plus half of Medium claims. 80% or more is High, 40% or less is Low.

## Decisions I made

**Built**
- Research once per provider, tailor per developer. Cheap and fast.
- Website-first search. No guessing the wrong app.
- Trust computed in code. "Unknown" is a valid answer.
- Alternatives are first-class. Often the fastest path is not full OAuth review.
- Sonnet for guides, Haiku for bulk extraction, Brave for search.
- Probes kept. They prove the flow exists, not that approval is granted.

**Skipped, and why**
- Accounts. Friction. Guides are public by link.
- Submitting apps for you. No provider exposes an API for it, and logging into your account is out of scope. The agent drafts, you submit.
- Per-step feedback. Noisy. One "Did this guide work?" per guide.
- Costs unless verified. A wrong number costs trust.
- Scraping Reddit or Quora directly. Search only.

**Deferred**
- Vendor grouping for suites (Microsoft: Teams, Outlook). Needs a database change.
- Re-verification and change alerts.
- Larger library, team sharing, durable job queue.

## Limitations

- Guides reflect public docs and threads at research time. Providers change rules. Check before you commit.
- Approval times and costs are often unpublished. They show as estimates or Unknown.
- Most claims are sourced, few are tested. Docs rendered only by JavaScript may not be readable.

## Run it

Needs Node 20+, pnpm, a Supabase project, Anthropic and Brave keys.

```bash
git clone https://github.com/Shubham8089/AuthGuide && cd AuthGuide && pnpm install
```

```bash
cp .env.example .env.local
```

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API |
| `BRAVE_SEARCH_API_KEY` | Web search |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database (service key is server only) |
| `RATE_LIMIT_SALT` | Random string for hashing IPs |
| `APP_BASE_URL` | Public site URL |
| `MODEL_EXTRACT`, `MODEL_SYNTH` | Default `claude-haiku-5-5`, `claude-sonnet-5-5` |
| `NEXT_PUBLIC_LOGO_DEV_TOKEN` | Optional logo.dev token. Letter tiles without it |

Run `supabase/migrations/` in order in the Supabase SQL editor. Then:

```bash
pnpm dev
```

```bash
pnpm test
```

Never commit secrets. Stack: Next.js 15, Tailwind, shadcn/ui, Supabase, Vercel. Functions run in Mumbai next to the database. Full design and status: [specs.md](./specs.md).
