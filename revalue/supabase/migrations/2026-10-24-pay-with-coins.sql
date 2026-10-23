-- ReValue: buy products with coins (2026-10-24). Run after 2026-10-23-wallet.sql.
-- Supabase → SQL Editor → New query → paste → Run. Safe to run more than once.
--
-- A coin purchase is a wallet row of kind "purchase" (coins out, linked to the order).
-- If the order is refunded, that row becomes "rejected" and the coins count again,
-- the same rule as a rejected withdrawal.

begin;

-- Orders remember how they were paid.
alter table public.orders add column if not exists pay_method text not null default 'promptpay'
  check (pay_method in ('promptpay', 'coins'));

-- Wallet rows: add the "purchase" kind and its link to the order.
alter table public.wallet_transactions add column if not exists order_id uuid unique references public.orders (id);

do $$
declare c record;
begin
  -- Replace the old check constraints (Postgres named them automatically).
  for c in select conname from pg_constraint
           where conrelid = 'public.wallet_transactions'::regclass and contype = 'c' loop
    execute format('alter table public.wallet_transactions drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.wallet_transactions
  add constraint wallet_kind check (kind in ('topup', 'withdraw', 'adjust', 'purchase')),
  add constraint wallet_status check (status in ('pending', 'approved', 'rejected')),
  add constraint wallet_baht check (baht >= 0),
  add constraint wallet_fee check (fee >= 0),
  add constraint wallet_method check (method in ('promptpay', 'card', 'slip')),
  add constraint wallet_coins check ((kind = 'adjust' and coins <> 0) or (kind <> 'adjust' and coins > 0)),
  add constraint wallet_shape check (
    (kind = 'topup' and method is not null) or
    (kind = 'withdraw' and bank_code is not null and account_number is not null and account_name is not null) or
    (kind = 'adjust' and status = 'approved' and reason is not null) or
    (kind = 'purchase' and order_id is not null)
  );

-- Purchases take coins out, like withdrawals.
create or replace view public.wallet_balances with (security_invoker = true) as
select
  user_id,
  coalesce(sum(coins) filter (where kind in ('topup', 'adjust') and status = 'approved'), 0)
    - coalesce(sum(coins) filter (where kind in ('withdraw', 'purchase') and status <> 'rejected'), 0) as available,
  coalesce(sum(coins) filter (where kind = 'topup' and status = 'pending'), 0) as pending_in,
  coalesce(sum(coins) filter (where kind = 'withdraw' and status = 'pending'), 0) as pending_out
from public.wallet_transactions
group by user_id;

-- The balance check inside both locked functions must count purchases too.
create or replace function public.wallet_available(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  select (coalesce(sum(coins) filter (where kind in ('topup', 'adjust') and status = 'approved'), 0)
        - coalesce(sum(coins) filter (where kind in ('withdraw', 'purchase') and status <> 'rejected'), 0))::integer
    from public.wallet_transactions where user_id = p_user;
$$;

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
  v_available := public.wallet_available(p_user);
  if v_available < p_coins then
    raise exception 'insufficient_coins' using hint = v_available::text;
  end if;
  insert into public.wallet_transactions (user_id, ref, kind, status, coins, fee, baht, bank_code, account_number, account_name)
  values (p_user, p_ref, 'withdraw', 'pending', p_coins, p_fee, p_baht, p_bank, p_number, p_name)
  returning * into v_row;
  return v_row;
end $$;

-- Pay for an order with coins, under the same per-user lock as withdrawals.
create or replace function public.wallet_buy(
  p_user uuid, p_ref text, p_coins integer, p_order uuid, p_title text
) returns public.wallet_transactions
language plpgsql security definer set search_path = public as $$
declare
  v_available integer;
  v_row public.wallet_transactions;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_user::text));
  v_available := public.wallet_available(p_user);
  if v_available < p_coins then
    raise exception 'insufficient_coins' using hint = v_available::text;
  end if;
  insert into public.wallet_transactions (user_id, ref, kind, status, coins, baht, order_id, reason, decided_at)
  values (p_user, p_ref, 'purchase', 'approved', p_coins, p_coins, p_order, p_title, now())
  returning * into v_row;
  return v_row;
end $$;

revoke all on function public.wallet_available(uuid) from public, anon, authenticated;
revoke all on function public.wallet_request_withdraw(uuid, text, integer, integer, numeric, text, text, text) from public, anon, authenticated;
revoke all on function public.wallet_buy(uuid, text, integer, uuid, text) from public, anon, authenticated;

commit;
