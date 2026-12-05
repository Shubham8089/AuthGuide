# AuthGuide

**How hard is it to get your OAuth app approved? Find out before you build.**

AuthGuide gives developers and AI-agent builders an evidence-backed, shareable guide for setting
up and getting approval for an OAuth app with any provider (Attio, Jira, Google Drive, …). It tells
you how hard it is, how long it takes, what is required, what can block you, which faster
alternatives exist, and what an agent can do for you versus what you must do yourself. Every claim
shows where it came from and how much to trust it.

> Live app: https://authguide.vercel.app · Build spec: [`specs.md`](./specs.md) · Verification report: [`VERIFICATION.md`](./VERIFICATION.md)

---

## 1. The problem

A developer building an AI agent wants their users to "Connect Attio" (or Jira, Drive, …). To do
that they usually need their **own OAuth app** registered with the provider, and sometimes
**approved**. Today they:

- piece together scattered documentation,
- discover review gates late (security assessments, app store reviews, partner programs),
- can't tell if setup takes an hour or weeks of waiting,
- email providers to understand requirements.

**Who is involved:**

| Party | Example | Role |
|---|---|---|
| Provider | Attio, Google | Owns the API and the approval rules. |
| Developer (our user) | You, building an agent/SaaS | Registers the OAuth app, gets approval. |
| End user | Your customer | Clicks "Connect", sees the consent screen. |

**Where managed OAuth fits:** platforms like Composio offer *managed* OAuth apps (their own
pre-approved app shared across developers). That's great to start, but developers still need their
own OAuth app when the provider isn't covered, when they need their own branding on the consent
screen, their own quotas/limits, compliance/control, or enterprise customers require it. AuthGuide
covers that path, and also points out when a lighter route is enough.

---

## 2. Who it's for

- **Primary:** developers / technical founders building agents or SaaS that connect to third-party apps.
- **Secondary:** PMs, leads, and security reviewers who receive a shared guide link and need to judge effort and risk.

---

## 3. How to use it

1. **Search** an app by name or website on the home page.
2. **Open its guide.** If it's in the library you see it immediately. If not, click
   **Generate** — an agent researches the provider live (about 1–4 minutes) and you can watch each step.
3. **Answer the short intake** (optional, ~30 seconds): what you need to do, how you handle data,
   who connects, whose permissions you act with, scale, timeline — plus up to 3 app-specific questions.
4. **Get your tailored guide** with a permanent link. Share it with your team.
5. **Use the drafted materials**: scope map, scope justification text, pre-submission checklist,
   listing copy, demo-video script, admin install note, rejection reply template.

---

## 4. Input and output

**Input**
- App name or URL (e.g. `Attio`, `jira`, `https://pactbase.in`).
- Optional intake answers:
  - Core (every app): capabilities, data handling, audience, account type, acts-as (workspace vs user), scale, timeline, existing app.
  - Per-app follow-ups (generated from what the research found, max 3), e.g. "REST API only or also App SDK?" for Attio, "Full Drive or `drive.file` only?" for Google Drive.

**Output — a guide with these sections**

| Section | What it tells you |
|---|---|
| Verdict | Difficulty (easy → very hard), build effort, approval wait, cost, one clear recommendation, overall confidence. |
| What changes this | Decisions that move the verdict (e.g. "going public adds review"). |
| Steps | Ordered plan; each step marked **you / agent / provider**, with effort and wait time. |
| Scopes | Recommended minimum scopes, scopes to avoid, sensitivity tiers. |
| Requirements | Privacy policy, domain, video, logos, security assessment, … |
| Blockers | What can stop you and how to handle it. |
| Alternatives | Faster paths when they fit: API keys, private/unpublished mode, managed OAuth, narrower scopes, sandbox. With trade-offs. |
| Agent vs you | What the agent did or drafted, and what only you can do. |
| Drafted materials | Copy-ready artifacts. |
| Unknowns | What we could not verify — stated plainly. |
| Claims & sources | Every fact with confidence, source links, verified quotes. |

---

## 5. Why you can trust it (the core of the product)

Anyone can ask a chatbot. AuthGuide shows **why** each line is true.

**Source tiers** (searched in this order): official docs → provider-run communities → developer
communities (Stack Overflow, GitHub, Reddit, Hacker News, dev.to) → other (blogs, Quora; leads only).

**Confidence per claim** (computed by code, not by the AI):

| Level | Meaning |
|---|---|
| **High** | Official source, exact quote verified in the page, fresh, no conflicting sources. |
| **Medium** | Official but paraphrased or stale, or ≥2 independent community sources agree. |
| **Low** | A single community source, a blog, or an inference. |
| **Unknown** | Nothing found. We say so instead of guessing. |

Plus: estimates (approval time, cost) are capped at Medium unless the provider states the number;
conflicting sources drop the level and show both sides; **Tested** marks steps that were actually
performed. Every quote is checked programmatically against the fetched page text, and every source
URL must be one the agent actually fetched — so the AI cannot invent citations.

Details: [`specs.md` §10](./specs.md#10-trust-model-sources-confidence-badges) and the in-app **Method** page.

---

## 6. How it works

```
search ─► library hit? ─► guide ─► intake ─► tailored guide (/g/:id, shareable)
             │ no
             ▼
   live research agent (job with visible progress)
   1 Resolve    identify the app, official site, docs root
   2 Discover   llms.txt / sitemap / targeted searches → candidate pages
   3 Fetch      read ~10 official pages safely (HTML → text)
   4 Extract    pull candidate facts with exact quotes (Claude Haiku)
   5 Community  check up to 3 Stack Overflow / Reddit / GitHub / forum threads
   6 Synthesize merge facts, find conflicts, write the guide + follow-up questions (Claude Sonnet)
   7 Verify     check every quote against the page, compute confidence (code)
```

Research runs **once per provider** and is cached (re-research after 30 days or on demand).
Tailoring to your answers is a **single fast step** on top of the cached research and can only
cite facts that research found.

---

## 7. Tech stack

- **Next.js 15** (App Router, TypeScript, Tailwind) on **Vercel** (auto-deploy from GitHub).
- **Supabase** Postgres for apps, sources, claims, guides, jobs.
- **Anthropic Claude** — Haiku 5.5 for extraction, Sonnet 5.5 for synthesis and tailoring.
- **Brave Search API** for discovery (official docs and community `site:` queries).
- **Zod** schemas shared across pipeline, API and UI.

---

## 8. Local setup

Prerequisites: Node 20+, pnpm, a Supabase project, an Anthropic API key, a Brave Search API key.

```bash
git clone <repo-url> authguide
```

```bash
cd authguide && pnpm install
```

```bash
cp .env.example .env.local
```

Fill `.env.local` (never commit it):

| Variable | What it is |
|---|---|
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `BRAVE_SEARCH_API_KEY` | Brave Search API subscription token |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server only) |
| `RATE_LIMIT_SALT` | Any random string, used to hash IPs |
| `APP_BASE_URL` | `http://localhost:3000` locally, production URL on Vercel |
| `MODEL_EXTRACT` / `MODEL_SYNTH` | Defaults `claude-haiku-5-5` / `claude-sonnet-5-5` |

Create the database schema: run `supabase/migrations/0001_init.sql` in the Supabase SQL editor (or `supabase db push`).

```bash
pnpm dev
```

Seed the library (runs the live research agent for the demo apps):

```bash
pnpm seed
```

Run tests:

```bash
pnpm test
```

**Deploy:** import the GitHub repo in Vercel, add the same environment variables for Production and
Preview, push to `main`.

---

## 9. Key decisions

1. **Research once per provider, tailor per developer.** Research is slow and costly; tailoring is
   one cheap call on cached facts. Makes the library and live generation the same system.
2. **Trust is computed, not generated.** The model proposes facts and quotes; code verifies quotes,
   rejects unfetched URLs, and scores confidence with a fixed rubric.
3. **Unknown is a valid answer.** For obscure apps the guide says what it could not find instead of guessing.
4. **Alternatives are first-class.** Often the fastest correct answer is "use an API key / private
   mode now, do OAuth review before customer #25".
5. **The agent drafts; the developer submits.** No provider we seeded exposes an API for registering
   or submitting OAuth apps, and logging into a developer's provider account is out of scope. The
   agent produces the materials that make approval faster.
6. **Focused scope:** 4 deeply checked seed guides + a working live generator beats 100 shallow guides.
7. **Claude for faithfulness, Haiku for cost.** Cheap model for bulk extraction, stronger model for
   cross-checking and writing.

---

## 10. Limitations

- Guides reflect public documentation and community reports at research time; providers change rules.
- Approval times and costs are often unpublished; those claims are usually Medium or lower.
- Only a few setup steps were actually attempted (see `VERIFICATION.md`); most claims are sourced, not tested.
- Community coverage is limited to a few threads per app via search; no direct Reddit/Quora APIs.
- No accounts; all guides are public by link. Live generation is rate-limited.
- JavaScript-only docs sites may not be readable by the fetcher.

---

## 11. Roadmap (v2)

Scheduled re-verification and change alerts · "managed OAuth available" cross-check (e.g. Composio)
· paste-your-rejection fix planner · durable job queue and tracing · full 100-app library · team
sharing and comments · browser-assisted setup where providers allow it.

---

## 12. For agents working on this repo

- Read [`specs.md`](./specs.md) fully before changing anything; it is the source of truth.
- `src/lib/schema.ts` is the contract between pipeline, API and UI — change it deliberately.
- Never hand-write provider facts into the database; fix prompts, sources, or the rubric and re-run research.
- Never commit secrets. Environment variable names live in `.env.example`.
