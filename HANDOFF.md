# ReValue: handoff for the next agent

Read `AGENTS.md` (team rules) first. This file says where things stand and what's next.
Last updated: 2026-10-24.

## What ReValue is

A Thai second-hand marketplace for students. One photo → AI writes the listing and suggests a fair
price; buyers pay into escrow (PromptPay or coins, Opn test mode) and money reaches the seller only
after the buyer confirms receipt. Live site: https://revalue-green.vercel.app (deploys from `main`
via the GitHub Action in `.github/workflows/vercel-deploy.yml`, owned by zaid-y).

## Frontend that exists (all in `revalue/src`)

| Area | Where | Notes |
|---|---|---|
| Theme, tokens, type scale, grid | `app/globals.css` | Light page `#fff4e5`, night theme, `type-h1/2/3`, `page-width`, `grid-12`, AI orb/pill, gold coin text |
| Header + menus | `components/Header.tsx` | Category panels open on **click**; category row centred from 1280 px |
| Home hero | `components/Hero.tsx`, `three/*` | 3D objects; buttons sit above the 3D layer |
| Product page | `components/ProductView.tsx`, `ChatWithSeller.tsx` | Buy (PromptPay / coins), chat with seller, shop link (verified sellers only) |
| Sell | `app/sell/page.tsx` | AI scan; **gated**: signed-in unverified users see `SellGate` (`components/VerifyGate.tsx`) |
| Chat | `app/chat/page.tsx`, `components/ChatThread.tsx`, `ChatSidebar.tsx` | 3 columns: chats · conversation · item + shipping steps (ship with photo, confirm receipt, review, support) |
| Public shop | `components/ShopView.tsx` | Profile layout; closed (`ShopClosed`) until verified |
| Seller hub | `app/seller/page.tsx`, `components/PayoutInfoForm.tsx` | Cover, stats, tabs, money summary that must reconcile (`lib/sellerRules.ts`), payout details form |
| Identity check | `app/seller/verify/page.tsx`, `app/admin/verify/page.tsx` | Thai ID checksum + photos; staff approve |
| Wallet (coins) | `app/wallet/**` | Balance in coin-gold text |
| Voice assistant | `components/VoiceAssistant.tsx` | Green "พูดกับ ReValue AI" pill, ring-wave orb, glass card |
| First-visit guides | `components/PageTour.tsx`, `lib/tours.ts` | Steps point at `data-tour="…"` elements; skippable; seen list in localStorage; reset in Settings |
| Settings | `app/settings/page.tsx` | Theme choice first (follow device / light / night) |

Shared pieces: `components/CommunityParts.tsx` (stars, avatar, photo picker, `MockNote` — hidden when
the database is connected), `lib/community.ts` (chat, reviews, KYC, support; real when Supabase is
connected), `lib/data.ts` (listings, profiles).

## Open items

**Frontend (can be done here):**
- Check on the live site with a real account: the `/sell` gate for unverified users, and the voice
  assistant's listening view (needs a microphone).
- "กำลังพิมพ์…" (typing) in chat needs realtime from the backend first.

**Backend (write specs, don't build — see `revalue/SELLER-SHOP.md`):**
- RLS: only verified sellers may insert listings.
- `payout_accounts`: extra columns (email, names, nationality, SWIFT, address); the form already sends them.
- Storage for seller cover photos (today kept in the owner's browser only).
- Support tickets still live in the browser.
- Identity check (`revalue/IDENTITY.md`): server-side payout name check, ThaiD endpoints (frontend
  card hidden behind `NEXT_PUBLIC_THAID_ENABLED`), phone OTP, age rule, deleting ID photos after review.

**Waiting on the user:**
- Section 2 of the design-system spec was never sent.
- If the live site lags behind `main`, someone with access must check GitHub Actions.

## Working tips

- Local `.env.local` has no Supabase keys, so localhost runs in **demo mode**: sample listings,
  sample chats/orders in `localStorage` (`revalue-community-v1`), no sign-in. Pages must work in
  both modes.
- The dev server sometimes serves stale CSS after edits to `globals.css`: stop it, delete
  `revalue/.next/dev`, start again.
- A production build check that doesn't disturb the dev server: copy `src public supabase
  next.config.ts tsconfig.json eslint.config.mjs package.json` to a separate folder and run
  `npx next build` there.
- Contrast: compute it (WCAG formula) for any new colour pair; text ≥ 4.5:1, UI borders ≥ 3:1.
- English: Settings → ภาษา / Language. Thai stays the source text; `components/Translator.tsx` swaps it
  for English from `lib/i18n/en.ts` (keyed by the Thai text, `{}` for filled-in values). **When you add
  or change Thai text, add its English line there**, or it shows in Thai in English mode.
