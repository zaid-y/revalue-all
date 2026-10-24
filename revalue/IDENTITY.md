# Seller identity check: what the backend needs to do

Written by the frontend seat for the backend team (zaid-y). The frontend parts below are already built.
Nothing here changes `api/`, `supabase/` or payments; those changes are yours.

## Today

`/seller/verify` collects, in 4 steps: full name, Thai ID number (checksum checked), a photo of the
front of the card, a selfie holding the card, and consent. It writes to `kyc_requests` (photos in the
private `kyc` bucket) and staff approve or reject at `/admin/verify`. Approval sets `profiles.verified`.

## 1. Payout account must be in the verified person's name (highest priority)

**Why:** stops someone verifying with a borrowed ID card and getting paid into their own account.

- **Frontend (done):** `PayoutInfoForm` and the payout part of `/settings` block saving when the
  account name doesn't match `kyc_requests.full_name`. Titles (นาย/นาง/นางสาว/Mr…), spaces and case
  are ignored (`namesMatch` in `src/lib/sellerRules.ts`). The owner name fields are pre-filled from the
  verified name.
- **Backend (needed):** `POST /api/payout-account` should do the same check, because the browser
  check can be bypassed. When the account name is in English and the ID name is in Thai, the frontend
  can't compare them and lets it through; the server should flag those for staff (or compare against the
  English name if ThaiD provides one, see 2).
- Reply with a Thai `error` message on mismatch; the forms already show `data.error`.

## 2. ThaiD (DOPA digital ID)

**Why:** checks against the civil registry directly, much harder to fake than photos, takes under a
minute, and we don't need to store ID photos at all.

- **First:** the team applies to DOPA (กรมการปกครอง) to become a ThaiD relying party. Conditions and
  timelines must be checked with DOPA directly; it probably needs a registered organisation.
- **Frontend (done, hidden):** `/seller/verify` shows a "ยืนยันด้วย ThaiD" card above the photo steps
  when `NEXT_PUBLIC_THAID_ENABLED=1`. The button is a plain link to `GET /api/kyc/thaid/start`.
  The photo route stays for people without ThaiD or without Thai nationality.
- **Backend (needed):**
  - `GET /api/kyc/thaid/start` — signed-in only; start the ThaiD sign-in flow with a `state` value
    tied to the session, redirect to ThaiD.
  - `GET /api/kyc/thaid/callback` — check `state`, exchange the code server-side (client secret never
    reaches the browser), read the person's ID-holder data, then:
    - if that ID number is already verified on another account → redirect to
      `/seller/verify?thaid=mismatch`;
    - otherwise mark the profile verified and redirect to `/seller/verify` (the page then shows
      "ยืนยันตัวตนแล้ว").
    - user cancelled → `/seller/verify?thaid=cancelled`; any other failure → `?thaid=failed`.
  - Store only what's needed: full name, a hash of the ID number (to stop one person running many
    shops), date of birth if the age rule (4) is adopted, and `verified_method = 'thaid'`.
  - Optional: expose `verified_method` on `profiles` so the shop page can show "ยืนยันด้วย ThaiD".

## 3. Phone number with OTP

**Why:** makes throwaway accounts harder and gives staff a way to reach a seller during a case.

- Needs an SMS provider (cost per message) configured in Supabase Auth or a separate endpoint.
- Once the backend has `POST /api/phone/send` and `POST /api/phone/verify` (or Supabase phone auth
  is on), the frontend adds a phone step to `/seller/verify` and shows the number as verified in
  settings. Not built yet, to avoid a button that does nothing.

## 4. Age (needs a decision first)

People under 20 are minors under Thai law; contracts they make without a guardian's consent can be
voided. The team needs to decide (ideally with someone who knows the law): block sellers under 20,
or allow them with a guardian's consent.

- ThaiD can provide the date of birth. For the photo route, staff can read it from the card.
- After the decision: a `birth_date` column on `kyc_requests` (or the profile), and the frontend adds
  the field and the matching message. Not built yet, because collecting a date of birth without a rule
  that uses it is just extra personal data.

## 5. Keep ID photos only as long as needed (PDPA)

- Delete `id_photo_path` and `selfie_path` files from the `kyc` bucket a set time after the decision
  (suggestion: 30 days after approval, 90 days after rejection for appeals), keep the decision itself.
- Only staff who review requests can read the bucket (already the case; keep it that way).
- When this runs, tell the frontend so the privacy page and the verify page can state the period.

## 6. Student badge (optional, later)

A "นักศึกษา" badge for sellers who confirm a university email (`*.ac.th`) by a link or code sent to it.
Needs an email-sending endpoint. Optional, never required, since not every user is a student.

## Not asked for on purpose

- The back of the ID card (its laser code can be misused). The verify page says we never ask for it.
- Religion on older cards: the page says it may be covered.
