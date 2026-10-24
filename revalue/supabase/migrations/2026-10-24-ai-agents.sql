-- Settings and activity log for the staff leader AI (/admin/ai). Run once in the Supabase SQL editor; safe to re-run.
-- Both tables are server-only: row security is on with no policies, so only the service role (admin routes) reads or writes.

create table if not exists public.ai_agents (
  agent text primary key check (agent in ('leader', 'payments', 'listings', 'verification')),
  enabled boolean not null default true,
  extra_rules text not null default '' check (char_length(extra_rules) <= 1000),
  hourly_limit integer check (hourly_limit between 1 and 500),  -- used on the leader row: questions per admin per hour
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

insert into public.ai_agents (agent, hourly_limit) values ('leader', 30) on conflict (agent) do nothing;
insert into public.ai_agents (agent) values ('payments'), ('listings'), ('verification') on conflict (agent) do nothing;

create table if not exists public.ai_activity (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  admin_id uuid references auth.users (id) on delete set null,
  question text not null check (char_length(question) <= 600),
  asked text[] not null default '{}',
  findings integer not null default 0,
  reply text check (char_length(reply) <= 4000),
  ms integer,
  ai_calls integer not null default 0,
  error text
);
create index if not exists ai_activity_recent on public.ai_activity (created_at desc);

alter table public.ai_agents enable row level security;
alter table public.ai_activity enable row level security;
