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
-- Buyer-seller chat, shop reviews and seller identity checks (was demo data in the browser).
-- Run once in the Supabase SQL editor. Safe to re-run.

-- ─── Chat ───────────────────────────────────────────────────────────────────
-- One chat per (listing, buyer).
create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id),
  check (buyer_id <> seller_id)
);
create index if not exists chat_threads_seller on public.chat_threads (seller_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('text', 'image', 'shipped', 'received')),
  body text check (char_length(body) <= 1000),
  image_path text,
  tracking text check (char_length(tracking) <= 40),
  created_at timestamptz not null default now(),
  check (kind <> 'text' or char_length(trim(body)) > 0),
  check (kind <> 'image' or image_path is not null)
);
create index if not exists chat_messages_thread on public.chat_messages (thread_id, created_at);

create table if not exists public.chat_reads (
  thread_id uuid references public.chat_threads (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade default auth.uid(),
  read_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);

alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;

drop policy if exists "members read threads" on public.chat_threads;
create policy "members read threads" on public.chat_threads for select to authenticated
  using (auth.uid() in (buyer_id, seller_id));

-- The buyer starts a chat about a listing, or the seller opens one for an order they received.
drop policy if exists "start a chat" on public.chat_threads;
create policy "start a chat" on public.chat_threads for insert to authenticated
  with check (
    seller_id = (select l.seller_id from public.listings l where l.id = chat_threads.listing_id)
    and (
      buyer_id = auth.uid()
      or (seller_id = auth.uid() and exists (
        select 1 from public.orders o where o.listing_id = chat_threads.listing_id and o.buyer_id = chat_threads.buyer_id))
    )
  );

drop policy if exists "members read messages" on public.chat_messages;
create policy "members read messages" on public.chat_messages for select to authenticated
  using (exists (select 1 from public.chat_threads t where t.id = thread_id and auth.uid() in (t.buyer_id, t.seller_id)));

-- Only the seller posts "shipped", only the buyer "received"; photos must sit in this chat's folder.
drop policy if exists "members send messages" on public.chat_messages;
create policy "members send messages" on public.chat_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (image_path is null or image_path like thread_id::text || '/%')
    and exists (
      select 1 from public.chat_threads t where t.id = thread_id and (
        (kind in ('text', 'image') and auth.uid() in (t.buyer_id, t.seller_id))
        or (kind = 'shipped' and auth.uid() = t.seller_id)
        or (kind = 'received' and auth.uid() = t.buyer_id)
      )
    )
  );

drop policy if exists "users manage own read markers" on public.chat_reads;
create policy "users manage own read markers" on public.chat_reads for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (
    select 1 from public.chat_threads t where t.id = thread_id and auth.uid() in (t.buyer_id, t.seller_id)));

-- Live updates in the chat (Realtime still applies the policies above).
do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.chat_threads;
exception when duplicate_object then null;
end $$;

-- Chat photos: private, one folder per chat, only its two members.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "chat members upload photos" on storage.objects;
create policy "chat members upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images' and exists (
    select 1 from public.chat_threads t where t.id::text = (storage.foldername(name))[1] and auth.uid() in (t.buyer_id, t.seller_id)));

drop policy if exists "chat members see photos" on storage.objects;
create policy "chat members see photos" on storage.objects for select to authenticated
  using (bucket_id = 'chat-images' and exists (
    select 1 from public.chat_threads t where t.id::text = (storage.foldername(name))[1] and auth.uid() in (t.buyer_id, t.seller_id)));

-- ─── Reviews ────────────────────────────────────────────────────────────────
-- One per finished order, by its buyer.
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  listing_title text not null default '',
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists reviews_seller on public.reviews (seller_id, created_at desc);

alter table public.reviews enable row level security;

drop policy if exists "reviews are public" on public.reviews;
create policy "reviews are public" on public.reviews for select using (true);

drop policy if exists "buyers review finished orders" on public.reviews;
create policy "buyers review finished orders" on public.reviews for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and exists (select 1 from public.orders o
      where o.id = order_id and o.buyer_id = auth.uid() and o.seller_id = reviews.seller_id and o.status = 'released')
  );

-- The item name comes from the order, not from the reviewer.
create or replace function public.review_fill_title() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.listing_title := coalesce((select title from public.orders where id = new.order_id), '');
  return new;
end $$;
drop trigger if exists review_fill_title on public.reviews;
create trigger review_fill_title before insert on public.reviews
  for each row execute function public.review_fill_title();

-- ─── Seller identity check ──────────────────────────────────────────────────
-- Staff decide through the server (service role); approving sets profiles.verified.
create table if not exists public.kyc_requests (
  user_id uuid primary key references public.profiles (id) on delete cascade default auth.uid(),
  full_name text not null check (char_length(full_name) between 3 and 120),
  id_masked text not null check (char_length(id_masked) <= 20), -- never the full ID number
  id_photo_path text,                                            -- removed after the decision
  selfie_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);

alter table public.kyc_requests enable row level security;

drop policy if exists "users read own kyc" on public.kyc_requests;
create policy "users read own kyc" on public.kyc_requests for select to authenticated
  using (user_id = auth.uid());

-- Users can send (or resend after a rejection) only a pending request for themselves.
drop policy if exists "users send own kyc" on public.kyc_requests;
create policy "users send own kyc" on public.kyc_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and decided_at is null and decided_by is null and reason is null);

drop policy if exists "users resend rejected kyc" on public.kyc_requests;
create policy "users resend rejected kyc" on public.kyc_requests for update to authenticated
  using (user_id = auth.uid() and status = 'rejected')
  with check (user_id = auth.uid() and status = 'pending' and decided_at is null and decided_by is null and reason is null);

-- ID photos: private; users upload into their own folder, only staff (service role) read them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kyc', 'kyc', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "users upload own kyc photos" on storage.objects;
create policy "users upload own kyc photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'kyc' and (storage.foldername(name))[1] = auth.uid()::text);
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

-- Listings are now posted only through /api/listings, which checks the seller is verified and the
-- market price came from the AI scan. Browsers may still edit their own listing, but only these columns.
-- Run after the site has deployed the new /api/listings route. Safe to re-run.
drop policy if exists "sellers create own listings" on public.listings;
revoke insert on public.listings from authenticated;
revoke update on public.listings from authenticated;
grant update (title, description, category, condition, price, photo_path, status) on public.listings to authenticated;
