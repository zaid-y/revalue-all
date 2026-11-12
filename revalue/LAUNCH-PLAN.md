# Launch plan: what the backend needs

Decided 2026-11-12. The frontend for the buy page is done; this file lists the server work it depends on.
Backend files belong to the backend seat (see AGENTS.md), so nothing here has been changed yet.

## The design

| Part | Rule |
|---|---|
| Fee | Free during launch (no end date yet) |
| In person | Buyer and seller meet and pay each other directly. ReValue holds no money and creates no order |
| Shipped | Held payment through Opn, as today |
| Sellers | Must be verified students: any ONE of student ID photo, school email, or invite code |
| Buyers | No check to browse or buy by shipping. To meet in person: verified the same way and from the seller's school |

## Frontend already done
- Product page: "นัดรับที่โรงเรียน / ส่งพัสดุ" (meet at school / ship it) choice. Meeting in person shows safety tips and the chat; it has no Buy button and no checkout. Shipping uses the existing `/api/checkout` flow.
- The site's copy no longer says "pay on the site only" for every trade. The terms clause now covers both kinds of trade.
- The same-school rule is shown as guidance only. Nothing checks it yet.

## Backend to do
1. **0% fee during launch:** set `FEE_PERCENT` in `src/lib/fees.ts` (used by `payouts.ts`) to 0. Only after that should the frontend show "ฟรีช่วงเปิดตัว" (free during launch).
2. **School on profiles:** add a `school` column and include it in the listing's seller data, so the product page can compare buyer and seller.
3. **Student verification** (alternatives to today's Thai ID check). Any one passes:
   - Student ID card photo, reviewed in `/admin/verify` like today's KYC.
   - School email: a one-time code sent to an address on an allowed school domain.
   - Invite code from an already-verified student at the same school (record who invited whom).
4. **Buyer verification for meetups:** the same methods, needed only before arranging an in-person meetup. Then enforce same-school (for example, refuse to open a meetup chat across schools).
5. **Optional:** `/api/checkout` accepts shipped orders only.
6. **Assistant rules:** `src/lib/ai.ts` (about line 343) still says "pay on the site only" and "5% fee". Update it to match the design.

## Still open (owner: product)
- When the free period ends, and the sign that triggers it.
- Under-20 policy (see `IDENTITY.md` section 4).
- Replies from Opn and Pay Solutions on payout fees, hold time, and minors as sellers.
