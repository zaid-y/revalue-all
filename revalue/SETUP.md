# ReValue phase 1 setup

Phase 1 connects real accounts, a real database, photo storage, and PromptPay checkout in **test mode**. You need two free accounts. Keep every secret key out of chat, screenshots, and git.

## 1. Supabase (accounts, database, photos)

1. Sign up at https://supabase.com and click **New project**.
   - Name: `revalue`
   - Database password: generate one and save it in a password manager.
   - Region: **Southeast Asia (Singapore)**, the closest to Thailand.
2. Open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, and click **Run**. This creates the tables, the security rules, and the `listing-photos` bucket.
3. Open **Authentication → Sign In / Providers → Email**:
   - Keep **Email** enabled.
   - For testing, turn **Confirm email** off so you can sign up without checking your inbox. Turn it back on before real users.
4. Open **Authentication → URL Configuration** and set **Site URL** to `http://localhost:3000`.
5. Open **Project Settings → API** (called **API Keys** in newer dashboards) and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / publishable** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY` (safe in the browser)
   - **service_role / secret** key → `SUPABASE_SERVICE_ROLE_KEY` (**server only, never share it**: it bypasses all security rules)

## 2. Opn Payments (PromptPay, test mode)

1. Sign up at https://dashboard.omise.co (Opn Payments, formerly Omise). You don't need to finish business verification to use test mode.
2. Make sure the dashboard toggle says **Test mode**.
3. Open **Keys** and copy:
   - **Public key** (`pkey_test_…`) → `OPN_PUBLIC_KEY`
   - **Secret key** (`skey_test_…`) → `OPN_SECRET_KEY` (server only)
4. The app refuses live keys (`skey_live_…`) on purpose. See "Before real money" below.

To pay in test mode: click **ซื้อเลย** on a listing to get a PromptPay QR, then open the charge in the Opn dashboard (**Charges**) and use **Mark as paid**. The order page updates within a few seconds.

Webhooks (optional): Opn can't reach `localhost`. Once the site is deployed, add `https://<your-domain>/api/webhooks/opn` under **Webhooks**. Until then, the app checks payment status itself while the QR is open.

## 3. Put the keys in the app

1. In the `revalue` folder, copy `.env.example` to `.env.local`.
2. Paste the values. For real AI photo analysis and search, add a free `GEMINI_API_KEY` from https://aistudio.google.com/apikey (or a paid `ANTHROPIC_API_KEY`).
3. Restart the dev server.

### Optional: add sample products

A new database is empty. To fill it with the 8 sample listings (each with a drawn photo marked ตัวอย่าง):

1. Start the app and sign up once, so there is an account to post them under.
2. In the `revalue` folder run `npm run seed`. To post them under a specific account, run `npm run seed -- "<display name>"`.

Running it again skips listings that account already has. Remove samples later from **ประกาศของฉัน**.

## 4. Try the whole flow

1. Sign up with account A and post an item from **ลงขาย**.
2. Sign out, sign up with account B, open the item, and click **ซื้อเลย**.
3. Mark the charge as paid in the Opn dashboard. Order status becomes **ชำระแล้ว · เงินถูกกักไว้**.
4. As account A, open **คำสั่งซื้อ** and enter a tracking number.
5. As account B, click **ได้รับของแล้ว** or **เปิดเคส**.

## Before real money (not done in phase 1)

- **Escrow licence.** Holding a buyer's money for a seller falls under Thailand's Escrow Act B.E. 2551. Only licensed escrow agents or banks may do it. Use a licensed partner and get legal advice before switching to live keys.
- **Seller payouts.** Releasing money currently only marks the order released. Phase 1b adds Opn **Recipients** (verified seller bank accounts) and **Transfers**.
- **e-KYC.** Seller identity checks need a Thai e-KYC provider (for example via NDID member banks or a commercial SDK).
- **PDPA.** The privacy policy and terms pages are drafts and need a lawyer's review.
- **ETDA.** Digital platform services must check the Royal Decree on Digital Platform Services and notify ETDA if it applies.
- **Coin wallet.** The top-up and withdraw screens run on mock data only. See `WALLET.md` for the backend plan and the licence it needs.
- **Chat, shops, reviews, identity checks.** The screens run on demo data in the browser. See `SELLER-SHOP.md` for the tables and routes the backend needs.

## Deploying (live site)

The live site is https://revalue-green.vercel.app. Every push to `main` that changes the `revalue` folder deploys it through the GitHub Action in `.github/workflows/vercel-deploy.yml` (about 1–2 minutes). Check progress in the repo's **Actions** tab.

- It deploys with the owner's `VERCEL_TOKEN` repository secret, because Vercel's free plan blocks automatic deploys of commits by anyone but the account owner.
- Vercel's own Git deploys are turned off in `vercel.json` so each push builds once.
- Keys live in Vercel → Project → Settings → Environment Variables, not in the repo. A new key must be added there too.
- To redeploy without a change: **Actions → Deploy to Vercel → Run workflow**.
