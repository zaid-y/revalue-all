-- ReValue phase 1 schema. Run once in Supabase: SQL Editor → New query → paste → Run.
-- Safe to re-run: every statement checks whether the object already exists.

-- ─── Profiles ────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'ผู้ใช้ใหม่',
  university text,
  verified boolean not null default false,   -- set by e-KYC later, never by the user
  sales_count integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);

drop policy if exists "users edit own profile name" on public.profiles;
create policy "users edit own profile name" on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

-- Users may only change their name and university, not verified/sales_count.
revoke update on public.profiles from authenticated;
grant update (display_name, university) on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Google sign-ups carry the person's name in their metadata; email sign-ups use the email prefix.
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1), 'ผู้ใช้ใหม่'), 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts created before this schema (e.g. by an earlier app on this project) get a profile too.
insert into public.profiles (id, display_name)
select id, coalesce(split_part(email, '@', 1), 'ผู้ใช้ใหม่') from auth.users
on conflict (id) do nothing;

-- ─── Listings ────────────────────────────────────────────────────────────────
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '',
  -- Same list as CATEGORY_INFO in src/lib/listings.ts. Existing projects: run supabase/migrations/2026-10-23-new-categories.sql.
  category text not null check (category in (
    'โทรศัพท์และแท็บเล็ต','คอมพิวเตอร์และไอที','เกมและอุปกรณ์เกม','เสื้อผ้าและแฟชั่น','นาฬิกาและเครื่องประดับ',
    'เฟอร์นิเจอร์','เครื่องใช้ไฟฟ้า','รถยนต์และยานพาหนะ','เครื่องมือช่าง','หนังสือและการศึกษา',
    'กีฬาและออกกำลังกาย','กล้องและอุปกรณ์ถ่ายภาพ','เครื่องดนตรี','ของสะสมและของวินเทจ','แม่และเด็ก'
  )),
  condition text not null default 'ดี',
  price integer not null check (price >= 20 and price <= 200000),
  market_low integer not null check (market_low > 0),
  market_high integer not null check (market_high >= market_low),
  weight_kg numeric,
  photo_path text,
  status text not null default 'active' check (status in ('active','reserved','sold','removed')),
  created_at timestamptz not null default now()
);

create index if not exists listings_status_created on public.listings (status, created_at desc);

alter table public.listings enable row level security;

drop policy if exists "anyone sees live listings" on public.listings;
create policy "anyone sees live listings" on public.listings for select
  using (status <> 'removed' or seller_id = auth.uid());

drop policy if exists "sellers create own listings" on public.listings;
create policy "sellers create own listings" on public.listings for insert to authenticated
  with check (seller_id = auth.uid() and status = 'active');

-- Sellers can edit or remove their listing only while nobody has bought it.
drop policy if exists "sellers edit own active listings" on public.listings;
create policy "sellers edit own active listings" on public.listings for update to authenticated
  using (seller_id = auth.uid() and status = 'active')
  with check (seller_id = auth.uid() and status in ('active','removed'));

-- ─── Orders ──────────────────────────────────────────────────────────────────
-- Orders are written only by the server (service role) so payment status can't be faked.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id),
  buyer_id uuid not null references public.profiles (id),
  seller_id uuid not null references public.profiles (id),
  title text not null,
  amount integer not null,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','held','shipped','released','dispute','refunded','cancelled')),
  opn_charge_id text unique,
  tracking_number text,
  dispute_reason text,
  paid_at timestamptz,
  shipped_at timestamptz,
  release_after timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  -- Buyer protection fee on top of the item price, and the payout that ends the order.
  buyer_fee integer not null default 0,
  payout_to text check (payout_to in ('seller', 'buyer')),
  payout_amount integer,
  payout_status text check (payout_status in ('waiting_account', 'queued', 'paid', 'failed')),
  opn_transfer_id text,
  payout_error text
);

create index if not exists orders_buyer on public.orders (buyer_id, created_at desc);
create index if not exists orders_payout_status on public.orders (payout_status) where payout_status is not null;
create index if not exists orders_seller on public.orders (seller_id, created_at desc);

alter table public.orders enable row level security;

drop policy if exists "buyer and seller see their orders" on public.orders;
create policy "buyer and seller see their orders" on public.orders for select to authenticated
  using (auth.uid() in (buyer_id, seller_id));

-- ─── Payout accounts (where sellers and refunded buyers get paid) ───────────
-- The full account number goes only to Opn; we keep the last digits.
create table if not exists public.payout_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  opn_recipient_id text not null,
  bank_code text not null,
  last_digits text not null,
  account_name text not null,
  updated_at timestamptz not null default now()
);

alter table public.payout_accounts enable row level security;

drop policy if exists "users read own payout account" on public.payout_accounts;
create policy "users read own payout account" on public.payout_accounts for select to authenticated
  using (user_id = auth.uid());

-- ─── Saved items (hearts) ────────────────────────────────────────────────────
create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

alter table public.favorites enable row level security;

-- Saved lists are private: each user sees and changes only their own.
drop policy if exists "users manage own favorites" on public.favorites;
create policy "users manage own favorites" on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── Photo storage ───────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Each user uploads only into a folder named with their own user id.
drop policy if exists "users upload own listing photos" on storage.objects;
create policy "users upload own listing photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "users delete own listing photos" on storage.objects;
create policy "users delete own listing photos" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─── Coin wallet (same as migrations/2026-10-23-wallet.sql) ─────────────────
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

-- ─── Pay with coins (same as migrations/2026-10-24-pay-with-coins.sql) ───────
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
