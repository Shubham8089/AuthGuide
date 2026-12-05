create table feedback (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references apps(id) on delete cascade,
  guide_id uuid references guides(id) on delete set null,
  step_order int,
  claim_key text,
  answer text not null check (answer in ('yes','somewhat','no')),
  note text,
  session_id text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index on feedback (app_id, claim_key);
create unique index feedback_one_per_session on feedback (app_id, coalesce(claim_key,''), coalesce(step_order,-1), session_id);
alter table feedback enable row level security;
