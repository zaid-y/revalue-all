-- Head admin: manage customers (coins, profile, block) and staff from /admin/customers instead of Supabase.
-- Run once in the Supabase SQL editor; safe to re-run. All tables are server-only (row security on, no policies).

-- Staff set from the page. ADMIN_EMAILS on Vercel still works as well; a head admin here manages both.
create table if not exists public.staff_roles (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  role text not null check (role in ('admin', 'head')),
  added_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
insert into public.staff_roles (email, role) values ('your-admin-email@example.com', 'head')
on conflict (email) do update set role = 'head';

-- Every change a head admin makes to a customer or to staff, with the reason.
create table if not exists public.admin_audit (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text,
  target_id uuid,
  target_email text,
  action text not null,
  detail jsonb not null default '{}',
  reason text
);
create index if not exists admin_audit_recent on public.admin_audit (created_at desc);
create index if not exists admin_audit_target on public.admin_audit (target_id, created_at desc);

-- Blocked accounts: sign-in is banned through Supabase Auth; this flag shows it on the page,
-- and listings hidden by a block are marked so unblocking restores exactly those.
alter table public.profiles add column if not exists blocked boolean not null default false;
alter table public.listings add column if not exists hidden_by_block boolean not null default false;

alter table public.staff_roles enable row level security;
alter table public.admin_audit enable row level security;

-- profiles.blocked is set by the server only (users may still edit just their name and university).
revoke update on public.profiles from authenticated;
grant update (display_name, university) on public.profiles to authenticated;
