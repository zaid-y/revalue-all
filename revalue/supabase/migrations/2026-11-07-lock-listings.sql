-- Listings are now posted only through /api/listings, which checks the seller is verified and the
-- market price came from the AI scan. Browsers may still edit their own listing, but only these columns.
-- Run after the site has deployed the new /api/listings route. Safe to re-run.
drop policy if exists "sellers create own listings" on public.listings;
revoke insert on public.listings from authenticated;
revoke update on public.listings from authenticated;
grant update (title, description, category, condition, price, photo_path, status) on public.listings to authenticated;
