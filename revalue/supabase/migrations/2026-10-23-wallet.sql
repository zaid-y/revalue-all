-- ReValue: coin wallet (2026-10-23). Test mode only until there is a Bank of Thailand e-money
-- licence or a licensed partner (see WALLET.md).
--
-- Who runs it: whoever manages the Supabase project, once. Supabase → SQL Editor → New query →
-- paste → Run. Safe to run more than once.
--
-- Every coin movement is one row; balances are computed from the rows, so they can't drift.
--   topup:    + coins once approved (PromptPay/card when paid, slip when staff approve)
--   withdraw: − coins as soon as requested (held), given back if rejected
--   adjust:   ± coins set by staff with a reason (bonus, correction). Add one in the Table Editor:
--             user_id, ref (any unique text), kind = adjust, status = approved, coins (+ or −), baht = 0, reason.

begin;

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  ref text not null unique,
  kind text not null check (kind in ('topup', 'withdraw', 'adjust')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  coins integer not null,
  baht numeric(12, 2) not null default 0 check (baht >= 0),
  fee integer not null default 0 check (fee >= 0),
  method text check (method in ('promptpay', 'card', 'slip')),
  opn_charge_id text unique,
  card_last4 text,
  slip_path text,
  bank_code text,
  account_number text,
  account_name text,
  opn_transfer_id text,
  reason text,
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'adjust' and coins <> 0) or (kind <> 'adjust' and coins > 0)),
  check (
    (kind = 'topup' and method is not null) or
    (kind = 'withdraw' and bank_code is not null and account_number is not null and account_name is not null) or
    (kind = 'adjust' and status = 'approved' and reason is not null)
  )
);

create index if not exists wallet_tx_user on public.wallet_transactions (user_id, created_at desc);
create index if not exists wallet_tx_queue on public.wallet_transactions (created_at) where status = 'pending';

alter table public.wallet_transactions enable row level security;

drop policy if exists "read own wallet rows" on public.wallet_transactions;
create policy "read own wallet rows" on public.wallet_transactions for select to authenticated
  using (auth.uid() = user_id);
-- No insert/update/delete policies: only server routes (service role) write.

create or replace view public.wallet_balances with (security_invoker = true) as
select
  user_id,
  coalesce(sum(coins) filter (where kind in ('topup', 'adjust') and status = 'approved'), 0)
    - coalesce(sum(coins) filter (where kind = 'withdraw' and status <> 'rejected'), 0) as available,
  coalesce(sum(coins) filter (where kind = 'topup' and status = 'pending'), 0) as pending_in,
  coalesce(sum(coins) filter (where kind = 'withdraw' and status = 'pending'), 0) as pending_out
from public.wallet_transactions
group by user_id;

-- Withdraw with a per-user lock, so two requests at once can't both pass the balance check.
create or replace function public.wallet_request_withdraw(
  p_user uuid, p_ref text, p_coins integer, p_fee integer, p_baht numeric,
  p_bank text, p_number text, p_name text
) returns public.wallet_transactions
language plpgsql security definer set search_path = public as $$
declare
  v_available integer;
  v_row public.wallet_transactions;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_user::text));
  select coalesce(sum(coins) filter (where kind in ('topup', 'adjust') and status = 'approved'), 0)
       - coalesce(sum(coins) filter (where kind = 'withdraw' and status <> 'rejected'), 0)
    into v_available from public.wallet_transactions where user_id = p_user;
  if v_available < p_coins then
    raise exception 'insufficient_coins' using hint = v_available::text;
  end if;
  insert into public.wallet_transactions (user_id, ref, kind, status, coins, fee, baht, bank_code, account_number, account_name)
  values (p_user, p_ref, 'withdraw', 'pending', p_coins, p_fee, p_baht, p_bank, p_number, p_name)
  returning * into v_row;
  return v_row;
end $$;

-- Staff decision on a pending row, under the same lock; a decided row never changes again.
create or replace function public.wallet_decide(
  p_id uuid, p_status text, p_reason text, p_admin uuid, p_transfer text
) returns public.wallet_transactions
language plpgsql security definer set search_path = public as $$
declare
  v_row public.wallet_transactions;
begin
  if p_status not in ('approved', 'rejected') then raise exception 'bad_status'; end if;
  select * into v_row from public.wallet_transactions where id = p_id;
  if not found then raise exception 'not_found'; end if;
  perform pg_advisory_xact_lock(hashtext('wallet:' || v_row.user_id::text));
  update public.wallet_transactions
     set status = p_status, reason = p_reason, decided_by = p_admin, decided_at = now(),
         opn_transfer_id = coalesce(p_transfer, opn_transfer_id)
   where id = p_id and status = 'pending'
  returning * into v_row;
  if not found then raise exception 'already_decided'; end if;
  return v_row;
end $$;

-- Only the server may call these.
revoke all on function public.wallet_request_withdraw(uuid, text, integer, integer, numeric, text, text, text) from public, anon, authenticated;
revoke all on function public.wallet_decide(uuid, text, text, uuid, text) from public, anon, authenticated;

-- Private bucket for transfer slips; the server hands out short-lived links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wallet-slips', 'wallet-slips', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

commit;
