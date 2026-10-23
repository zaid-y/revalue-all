-- ReValue: buyer protection fee and real payouts through Opn transfers (2026-10-23).
--
-- Who runs it: whoever manages the Supabase project, once, right after pulling the
-- commit that adds this file. Supabase → SQL Editor → New query → paste → Run.
-- Until it runs, checkout and payouts fail because these columns and the table don't exist.
-- Safe to run more than once.

begin;

-- Orders: the fee the buyer paid on top of the item price, and the payout that ends the order.
-- payout_to: who gets the money (seller on release, buyer on refund).
-- payout_status: waiting_account (no bank account yet) → queued (Opn transfer created) → paid | failed.
alter table public.orders add column if not exists buyer_fee integer not null default 0;
alter table public.orders add column if not exists payout_to text check (payout_to in ('seller', 'buyer'));
alter table public.orders add column if not exists payout_amount integer;
alter table public.orders add column if not exists payout_status text
  check (payout_status in ('waiting_account', 'queued', 'paid', 'failed'));
alter table public.orders add column if not exists opn_transfer_id text;
alter table public.orders add column if not exists payout_error text;

create index if not exists orders_payout_status on public.orders (payout_status) where payout_status is not null;

-- Where each user gets paid. The full account number goes only to Opn; we keep the last digits.
create table if not exists public.payout_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  opn_recipient_id text not null,
  bank_code text not null,
  last_digits text not null,
  account_name text not null,
  updated_at timestamptz not null default now()
);

alter table public.payout_accounts enable row level security;

-- Users see their own; only the server (service role) writes.
drop policy if exists "users read own payout account" on public.payout_accounts;
create policy "users read own payout account" on public.payout_accounts for select to authenticated
  using (user_id = auth.uid());

commit;
