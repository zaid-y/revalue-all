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
