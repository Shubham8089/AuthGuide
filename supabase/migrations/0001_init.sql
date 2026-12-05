create extension if not exists "pgcrypto";

-- One row per provider
create table apps (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,              -- "attio", "jira", "google-drive"
  name          text not null,                     -- "Attio"
  website       text,                              -- "https://attio.com"
  docs_root     text,                              -- "https://docs.attio.com"
  category      text,                              -- "CRM", "Project management", …
  summary       text,                              -- one line
  is_seeded     boolean not null default false,    -- part of curated library
  status        text not null default 'pending',   -- pending | researching | ready | failed
  fact_base     jsonb,                              -- FactBase (§9), denormalized for fast reads
  followup_questions jsonb,                         -- IntakeQuestion[] (§11)
  default_guide jsonb,                              -- Guide (§9) with intake = null
  overall_confidence text,                          -- high | medium | low | unknown
  last_researched_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Every URL we fetched and used
create table sources (
  id            uuid primary key default gen_random_uuid(),
  app_id        uuid not null references apps(id) on delete cascade,
  url           text not null,
  title         text,
  tier          text not null,     -- official | provider_community | dev_community | other
  site          text,              -- "docs.attio.com", "stackoverflow.com", "reddit.com"
  published_at  timestamptz,       -- if detectable
  fetched_at    timestamptz not null default now(),
  content_md    text,              -- cleaned text, capped at 200 KB; used for quote verification
  content_hash  text,
  http_status   int,
  unique (app_id, url)
);

-- Atomic facts
create table claims (
  id            uuid primary key default gen_random_uuid(),
  app_id        uuid not null references apps(id) on delete cascade,
  key           text not null,     -- stable key, e.g. "review.required_for_public"
  section       text not null,     -- see ClaimSection enum (§9)
  statement     text not null,
  claim_type    text not null,     -- hard_fact | estimate
  confidence    text not null,     -- high | medium | low | unknown
  confidence_reasons jsonb not null,  -- string[] explaining the rubric result
  evidence      jsonb not null,    -- Evidence[] (§9)
  conflict      boolean not null default false,
  tested        boolean not null default false,
  created_at    timestamptz not null default now()
);

-- Tailored guides (shareable)
create table guides (
  id            uuid primary key default gen_random_uuid(),
  app_id        uuid not null references apps(id) on delete cascade,
  intake        jsonb,             -- IntakeAnswers (§11); null = default guide
  intake_hash   text,              -- sha256 of normalized intake, for caching
  guide         jsonb not null,    -- Guide (§9)
  model         text,
  created_at    timestamptz not null default now(),
  unique (app_id, intake_hash)
);

-- Live generation jobs
create table jobs (
  id            uuid primary key default gen_random_uuid(),
  query         text not null,     -- raw user input
  app_id        uuid references apps(id) on delete set null,
  status        text not null default 'queued',  -- queued | running | done | failed
  error         text,
  cost_usd      numeric(10,4) default 0,
  started_at    timestamptz,
  finished_at   timestamptz,
  created_at    timestamptz not null default now()
);

create table job_events (
  id            bigserial primary key,
  job_id        uuid not null references jobs(id) on delete cascade,
  step          text not null,     -- resolve | discover | fetch | extract | community | synthesize | verify | done | error
  message       text not null,     -- human readable: "Found docs index at docs.attio.com/llms.txt"
  data          jsonb,
  created_at    timestamptz not null default now()
);
create index on job_events (job_id, id);

-- Abuse/cost control
create table usage (
  day           date not null,
  ip_hash       text not null,
  generations   int not null default 0,
  primary key (day, ip_hash)
);

-- Verification log (§22)
create table verifications (
  id            uuid primary key default gen_random_uuid(),
  claim_id      uuid references claims(id) on delete cascade,
  method        text not null,     -- manual_doc_check | setup_attempt | quote_check
  result        text not null,     -- confirmed | corrected | unverifiable
  note          text,
  checked_at    timestamptz not null default now()
);

-- v1: no RLS client access; everything goes through server routes with the service role.
alter table apps enable row level security;
alter table sources enable row level security;
alter table claims enable row level security;
alter table guides enable row level security;
alter table jobs enable row level security;
alter table job_events enable row level security;
alter table usage enable row level security;
alter table verifications enable row level security;
-- (No policies = anon key cannot read/write. Service role bypasses RLS.)
