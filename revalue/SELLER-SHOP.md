# Chat, seller shops, reviews, identity checks, support: backend handoff

> **Update 2026-10-24:** chat (live, with photos), reviews and identity checks are now real:
> `supabase/migrations/2026-10-24-chat-reviews-kyc.sql`, staff routes `/api/admin/kyc` and
> `/api/admin/kyc/[userId]` (approving sets `profiles.verified`, ID photos are deleted after every
> decision). Only **support tickets** still live in the browser. The draft below is kept for reference.

The screens are built. Orders are already real; chat, reviews, identity checks and support tickets
still live in the browser (`localStorage`) as demo data. This file lists what the backend needs so the
frontend can switch over by changing one file: `src/lib/community.ts`.

## What's built

| Page | Who | What it does | Data today |
|---|---|---|---|
| `/chat` | buyer, seller | Inbox, filter all / buying / selling, unread marker | demo |
| `/chat/[id]` | the buyer and seller of one item | Messages and photos. Seller: **confirm shipped** (tracking number + parcel photo, both required). Buyer: **confirm received** (asks first), then a 1–5 star review. Both: **report to support** (topic + details) | messages demo; ship/confirm call the real `/api/orders/[id]` |
| Product page | buyer | "แชตกับผู้ขาย" opens or creates the chat; seller rating and "ดูร้านค้า" | demo |
| `/orders` | both | "แชตกับผู้ซื้อ/ผู้ขาย" on each paid order | real orders |
| `/shop/[id]` | anyone | Public shop: name, verified badge, university, join date, sales count, rating, tabs: on sale / sold / reviews with star breakdown | profile + listings real; reviews demo |
| `/seller` | the seller | Money summary, tabs: unsold / sold / pending / transfer history, verification banner | real orders |
| `/seller/verify` | the seller | Full name, Thai ID (checksum), ID photo, selfie with ID, consent | demo |
| `/admin/verify` | staff | Approve or reject (with reason) identity requests, photos side by side | demo |
| `/admin/support` | staff | Open / closed tickets, the whole chat attached, reply and close | demo |

Demo mode (no Supabase keys) seeds sample chats, orders, reviews, one identity request and one ticket,
all marked ตัวอย่าง, so every screen can be tried on localhost.

## Money summary (`/seller`) — must always add up

Computed in `src/lib/sellerRules.ts` (`sellerSummary`, tested) from the seller's own orders only:

- **ขายสำเร็จทั้งหมด** = sum of `released` orders (payout amount to the seller)
- **โอนเข้าบัญชีแล้ว** = released with `payout_status = 'paid'`
- **รอโอนเข้าบัญชี** = released with any other payout status (`queued`, `waiting_account`, `failed`, none)
- **รอดำเนินการ** = `held` + `shipped` + `dispute` (paid by the buyer, still held)
- The page shows `ขายสำเร็จ = โอนแล้ว + รอโอน` and marks it red if it ever doesn't match.

Sales money goes to the seller's bank automatically (existing payout flow), so there is no withdraw
button for sales; the transfer history is the list of released orders with their payout status.
Nothing new is needed on the backend for this page.

## Tables to add (draft)

```sql
-- One chat per (listing, buyer).
create table public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id),
  buyer_id uuid not null references public.profiles (id),
  seller_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  sender_id uuid references public.profiles (id),          -- null = system event
  kind text not null check (kind in ('text','image','shipped','received','support')),
  body text check (char_length(body) <= 1000),
  image_path text,                                           -- private bucket chat-images
  tracking text,
  created_at timestamptz not null default now()
);

create table public.chat_reads (
  thread_id uuid references public.chat_threads (id) on delete cascade,
  user_id uuid references public.profiles (id),
  read_at timestamptz not null,
  primary key (thread_id, user_id)
);

-- Written only by the server, after the order is released, one per order.
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id),
  seller_id uuid not null references public.profiles (id),
  buyer_id uuid not null references public.profiles (id),
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(body) <= 500),
  created_at timestamptz not null default now()
);

create table public.kyc_requests (
  user_id uuid primary key references public.profiles (id),
  full_name text not null,
  id_last3 text not null,                                    -- never store the full number in plain text
  id_photo_path text not null,                               -- private bucket kyc, delete after decision
  selfie_path text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null,                                  -- SP-XXXXXX
  thread_id uuid references public.chat_threads (id),
  order_id uuid references public.orders (id),
  from_id uuid not null references public.profiles (id),
  role text not null check (role in ('buyer','seller')),
  topic text not null,
  detail text not null check (char_length(detail) between 10 and 800),
  status text not null default 'open' check (status in ('open','resolved')),
  reply text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
```

Rules (RLS): a thread and its messages are readable only by its buyer and seller (and staff through
the service role). Reviews are public. KYC rows: the owner reads their own; nobody else except staff.
Tickets: the sender reads their own.

## Routes to add

| Frontend function (`community.ts`) | Route |
|---|---|
| `openThread`, `openThreadForOrder` | `POST /api/chat` `{ listingId }` or `{ orderId }` → thread id |
| `useCommunity().threads` | `GET /api/chat` (inbox) · `GET /api/chat/[id]` (messages) · Supabase Realtime on `chat_messages` |
| `sendText`, `sendImage` | `POST /api/chat/[id]/messages` (image → `chat-images` bucket) |
| `postShipped` | part of `POST /api/orders/[id]` `{ action: "ship", trackingNumber, photo }`: save the photo, write the `shipped` message in the same request |
| `postReceived` | part of `{ action: "confirm" }`: write the `received` message |
| `reportSupport` | `POST /api/support` |
| `resolveTicket` | `GET /api/admin/support`, `POST /api/admin/support/[id]` (`requireAdmin()`) |
| `addReview` | `POST /api/orders/[id]/review`: buyer only, order `released`, once |
| `submitKyc` | `POST /api/kyc` (photos to private bucket `kyc`) |
| `decideKyc` | `POST /api/admin/kyc/[userId]`: approve sets `profiles.verified = true` |

## Verified sellers only

Unverified users can't sell or have a shop: `/sell` shows a "verify first" gate to signed-in
unverified users (guests can still try a scan), `/shop/[id]` shows "ร้านนี้ยังไม่เปิด", and the
product page hides "ดูร้านค้า" for unverified sellers. The page check is not enough on its own,
so please enforce it in the database too:

```sql
drop policy if exists "sellers create own listings" on public.listings;
create policy "sellers create own listings" on public.listings for insert to authenticated
  with check (
    seller_id = auth.uid() and status = 'active'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.verified)
  );
```

Existing listings from sellers who were never verified stay up; decide whether to hide them.

## Payout details (seller hub › ตัวเลือกการรับเงิน)

`src/components/PayoutInfoForm.tsx` collects every field below (all required, checked by
`checkPayoutInfo` in `sellerRules.ts`) and posts them to `POST /api/payout-account`. The API saves
only bank, last digits and account name today; the rest are sent but dropped. Please add:

```sql
alter table public.payout_accounts
  add column if not exists email text,
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists nationality text,
  add column if not exists swift_code text,
  add column if not exists street text,
  add column if not exists city text,
  add column if not exists province text,
  add column if not exists post_code text check (post_code ~ '^[0-9]{5}$');
```

Request body: `{ bankCode, accountNumber, accountName, email, firstName, lastName, nationality,
swift, address: { street, city, province, postCode } }`. `GET` should return the same fields
(never the full account number) so the form can show them. This is personal data under PDPA:
owner and staff only.

## Several photos per listing

The sell page now lets sellers add up to 6 photos. Without a schema change, extra photos are saved in
the `listing-photos` bucket next to the main one: `<user>/<id>.jpg` (in `photo_path`), then
`<user>/<id>-2.jpg` … `<user>/<id>-6.jpg`. The product page finds them by trying those names in order
(`src/lib/photos.ts`). Existing storage policies already allow this (own folder).

Nice to have later (backend):
- A `photo_paths text[]` column on `listings`, so the page can read the list instead of trying names.
- When a listing is removed, delete its `-2…-6` files too.
- `api/admin/listings` and `api/admin/disputes` show only the main photo; staff may want all of them.

## Before going live

- **PDPA:** ID photos and numbers are sensitive personal data. Encrypt at rest, restrict to staff,
  delete photos after the decision, log who viewed them, and add this purpose to the privacy policy.
- **Chat safety:** block or warn on bank account numbers and "transfer outside" phrases; keep chats as
  dispute evidence for a fixed period.
- **Reviews:** only from released orders (already enforced in the UI); the server must enforce it too.
