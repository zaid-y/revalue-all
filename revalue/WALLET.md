# Coin wallet (feature 1): backend handoff

> **Status (2026-10-23): the backend is built**, in Opn TEST mode. `src/lib/wallet.ts` now calls the API routes below; the mock store and "clear mock data" button are gone. Schema: `supabase/migrations/2026-10-23-wallet.sql` (run on the shared project). It adds a third row kind, **`adjust`**: staff give or remove coins by inserting a row in the Supabase Table Editor (`kind = adjust`, `status = approved`, `coins` + or −, `baht = 0`, a `reason`, any unique `ref`). Approving a withdrawal sends an Opn transfer to the account in the request. Card top-ups use Omise.js tokens and 3-D Secure. Real money still needs everything under "Before real money".

The wallet screens were first built with **mock data saved in the browser** (`localStorage`). The sections below are the original handoff: what exists, the rules, the draft schema, and the API the pages expect.

## What's built (frontend)

| Page | What it does |
| --- | --- |
| `/wallet` | Balance (usable, waiting for slip check, held for withdrawal), history with filters, rules, "clear mock data" |
| `/wallet/topup` | Amount → method → result. PromptPay QR and card succeed at once (simulated); slip upload goes to "waiting for review" |
| `/wallet/withdraw` | Amount with fee breakdown, bank account form (bank, account number, holder name), confirm step, request goes to "waiting for approval" |
| `/admin/wallet` | Staff queue (oldest first): view slip, copy account number, approve or reject with a reason the user sees. Tab in `AdminNav` |

Links: header links bar, account menu and phone menu ("กระเป๋าคอยน์").

Files:

- `src/lib/walletRules.ts`: **all rules and types in one place** (rate, limits, fee, bank list, checks). Unit tests in `walletRules.test.ts` (`npm test`).
- `src/lib/wallet.ts`: the mock store. **This is the only file to replace** when the backend exists. Keep the same function names and the `WalletTx` shape, and the pages won't need changes.
- `src/components/WalletParts.tsx`: shared UI (status label, history row, steps, rules box).

The unit is spelled `คอยน์` (the usual Thai spelling of "coin"). Change `COIN` in `walletRules.ts` to rename it everywhere.

## Rules (from `walletRules.ts`)

| Rule | Value |
| --- | --- |
| Rate | 1 baht = 1 coin, both ways (`COINS_PER_BAHT`) |
| Top-up | ฿20–฿50,000 per time, whole baht |
| Withdraw | 100–50,000 coins per time, whole coins |
| Withdraw fee | 10 coins flat + 0% (`feeCoins`, `feePercent`) |
| Payout | 1–2 working days after approval |
| Slip review | within 24 hours |

The server must check the same rules again. Never trust amounts sent from the browser.

## Statuses

```
top-up  PromptPay/card:  (charge created) ──paid──▶ approved          (failed/expired: no row, or rejected)
top-up  slip:            pending ──staff──▶ approved | rejected (reason)
withdraw:                pending ──staff──▶ approved (money sent) | rejected (reason, coins returned)
```

Balance is derived from the rows, so it can't drift:

- **available** = approved top-ups − withdrawals that are pending or approved
- **pending in** = pending top-ups (slips), not spendable yet
- **pending out** = pending withdrawals (already taken out of available, so they can't be spent twice)

Decided rows never change again.

## Draft schema (review before running; not in `migrations/` on purpose)

```sql
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  ref text not null unique,                          -- e.g. TP-1A2B3C / WD-4D5E6F, shown to users and support
  kind text not null check (kind in ('topup', 'withdraw')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  coins integer not null check (coins > 0),
  baht numeric(12, 2) not null check (baht >= 0),    -- top-up: paid; withdraw: paid out after fee
  fee integer not null default 0 check (fee >= 0),
  method text check (method in ('promptpay', 'card', 'slip')),
  opn_charge_id text unique,                         -- makes the payment webhook idempotent
  card_last4 text,
  slip_path text,                                    -- private bucket "wallet-slips"
  bank_code text,
  account_number text,                               -- personal data: staff and owner only
  account_name text,
  reason text,                                       -- shown to the user when rejected
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (kind = 'topup' and method is not null) or
    (kind = 'withdraw' and bank_code is not null and account_number is not null and account_name is not null)
  )
);

create index if not exists wallet_tx_user on public.wallet_transactions (user_id, created_at desc);
create index if not exists wallet_tx_queue on public.wallet_transactions (created_at) where status = 'pending';

alter table public.wallet_transactions enable row level security;

drop policy if exists "read own wallet rows" on public.wallet_transactions;
create policy "read own wallet rows" on public.wallet_transactions for select using (auth.uid() = user_id);
-- No insert/update/delete policies: only server routes (service role) write.

create or replace view public.wallet_balances with (security_invoker = true) as
select
  user_id,
  coalesce(sum(coins) filter (where kind = 'topup' and status = 'approved'), 0)
    - coalesce(sum(coins) filter (where kind = 'withdraw' and status <> 'rejected'), 0) as available,
  coalesce(sum(coins) filter (where kind = 'topup' and status = 'pending'), 0) as pending_in,
  coalesce(sum(coins) filter (where kind = 'withdraw' and status = 'pending'), 0) as pending_out
from public.wallet_transactions
group by user_id;
```

Withdrawals need a lock so two requests at once can't both pass the balance check. One way: a `security definer` function, callable by the service role only, that takes `pg_advisory_xact_lock(hashtext(user_id::text))`, re-reads `available`, raises if it's too low, then inserts the row. Do the same lock in the staff decision function, and refuse to decide a row whose status isn't `pending`.

## API the pages expect

Replace each mock function in `src/lib/wallet.ts` with a call to one of these routes.

| Mock function | Route | Server does |
| --- | --- | --- |
| `useWallet()` | `GET /api/wallet` | Signed-in user's balance + rows (newest first). Return slip URLs as short-lived signed URLs |
| `topUpInstant(baht, "promptpay")` | `POST /api/wallet/topup` `{ baht, method: "promptpay" }` | Opn charge with a PromptPay source; return the QR like `/api/checkout` does. Credit coins in `/api/webhooks/opn` on `charge.complete` + `successful`, keyed by `opn_charge_id` |
| `topUpInstant(baht, "card", last4)` | `POST /api/wallet/topup` `{ baht, method: "card", token }` | The browser turns the card into a token with Omise.js. **Card numbers must never reach our server** (PCI DSS). Handle 3-D Secure `authorize_uri` |
| `submitSlip(baht, slip)` | `POST /api/wallet/slip` (multipart) | Check it's an image ≤ 10 MB, save to private bucket `wallet-slips/<user>/<id>.jpg`, insert a pending row |
| `requestWithdraw(coins, account)` | `POST /api/wallet/withdraw` | Re-check rules, lock, insert a pending row. Rate-limit (`src/lib/rateLimit.ts`) |
| `decide(id, status, reason)` | `POST /api/admin/wallet/[id]` `{ decision, reason }` | `requireAdmin()` from `src/lib/admin.ts`; reason required for reject; set `decided_by`, `decided_at` |
| (admin list) | `GET /api/admin/wallet?status=pending` | `requireAdmin()`; all users' rows with display name |
| `resetDemo()` | none | Remove the button when the real backend lands |

Errors: return `{ error: "<Thai message for the user>" }` with a 4xx status, the same as the other routes. The pages already show `error` text.

## Before real money

This must stay in test mode until these are done. Get legal advice; this list isn't legal advice.

- **Bank of Thailand licence.** Stored value that people top up and can cash out is likely **e-money** under the Payment Systems Act B.E. 2560. Running it needs a BOT licence, or a licensed partner that holds the funds.
- **KYC and AML.** Verify identity before withdrawals (e-KYC), and keep records and report suspicious activity under AMLO rules. Only pay out to accounts whose name matches the verified user.
- **Slip fraud.** Fake and reused slips are common. Check every slip against the bank statement, or use a slip-verification API, before approving.
- **PDPA.** Bank account numbers and slips are personal data. Restrict access, keep them only as long as needed, and add them to the privacy policy.
- **Payouts.** Approving currently only changes the status. Real payouts need Opn **Recipients** and **Transfers**, or a bank API, plus reconciliation.
