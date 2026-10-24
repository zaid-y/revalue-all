# Seller identity check: what the backend needs to do

Written by the frontend seat for the backend team (zaid-y). The frontend parts below are already built.
Nothing here changes `api/`, `supabase/` or payments; those changes are yours.

## Today (frontend done)

`/seller/verify` is a stepper (6 steps, 7 for companies):

1. **ID details**: person or company; full name, Thai ID number (checksum), date of birth (day /
   month / Buddhist year, stored as `YYYY-MM-DD`), laser code from the back of the card
   (2 letters + 10 digits).
2. **Card photos**: front and back.
3. **Face**: a plain face photo (compared with the card photo) and a photo holding the card.
4. **Shop and contact**: shop name, mobile number, current address; the sign-in email is shown.
5. **Payout account**: bank, number, account name. For a person the name must match the card
   (`namesMatch`); saved through the existing `POST /api/payout-account` after the request is sent.
6. **Company only**: company name, 13-digit juristic number, DBD certificate photo, signed copy of
   the signatory's ID card.
7. **Review**: everything with edit links, then consent.

Rules live in `checkKyc` (`src/lib/sellerRules.ts`, with tests). Staff see the new details and photos
at `/admin/verify` when they are present.

### New columns the frontend already sends (please add to `kyc_requests`)

| column | type | notes |
|---|---|---|
| `seller_kind` | text (`person` / `company`) | |
| `birth_date` | date | |
| `laser_id` | text | **sensitive**: see below |
| `id_back_photo_path` | text | `kyc` bucket |
| `face_photo_path` | text | `kyc` bucket |
| `shop_name` | text | |
| `phone` | text | digits only, unverified until OTP (3) |
| `address` | text | |
| `company_name`, `company_id` | text | company only |
| `company_cert_path`, `signer_id_copy_path` | text | `kyc` bucket, company only |

Until these exist, `submitKyc` gets `PGRST204` (unknown column), deletes the extra photos it
uploaded, and sends only the old columns, so live sign-ups keep working. Once the columns are added
nothing else changes on the frontend. `/api/admin/kyc` should then also return these fields, with
signed links for the four new photo paths (`idBackPhoto`, `facePhoto`, `companyCert`, `signerIdCopy`).

### Laser code

Only worth collecting if it is checked: send ID number + name + date of birth + laser code to DOPA's
card-status check (through an approved provider) and store the result. After the check, clear
`laser_id` or keep it encrypted; never return it to the browser except to staff reviewing that
request. If no check is set up, the team should consider dropping the field instead.

### Face match

Staff compare the face photo with the card photo by eye today. An automatic face match / liveness
check needs a vendor SDK (cost per check); worth it once there are more sign-ups than staff can review.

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
- The form already collects the mobile number (`phone`). Once the backend has `POST /api/phone/send`
  and `POST /api/phone/verify` (or Supabase phone auth is on), the frontend adds the code entry to the
  contact step and shows the number as verified in settings.

## 4. Age (needs a decision first)

People under 20 are minors under Thai law; contracts they make without a guardian's consent can be
voided. The team needs to decide (ideally with someone who knows the law): block sellers under 20,
or allow them with a guardian's consent.

- ThaiD can provide the date of birth. For the photo route, staff can read it from the card.
- The form now collects the date of birth and staff see the age. After the decision, the backend
  enforces it (reject, or ask for a guardian's consent) and tells the frontend which message to show.

## 5. Keep ID photos only as long as needed (PDPA)

- Delete `id_photo_path` and `selfie_path` files from the `kyc` bucket a set time after the decision
  (suggestion: 30 days after approval, 90 days after rejection for appeals), keep the decision itself.
- Only staff who review requests can read the bucket (already the case; keep it that way).
- When this runs, tell the frontend so the privacy page and the verify page can state the period.

## 6. Student badge (optional, later)

A "นักศึกษา" badge for sellers who confirm a university email (`*.ac.th`) by a link or code sent to it.
Needs an email-sending endpoint. Optional, never required, since not every user is a student.

## Note

The back of the card is now collected for the laser code check. Treat those photos and the code as
the most sensitive data we hold: private bucket, staff-only access, deleted on the schedule in (5).
