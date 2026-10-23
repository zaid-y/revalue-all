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
