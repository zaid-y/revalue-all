import Link from "next/link";
import { formatBaht, priceBadge, type Listing } from "@/lib/listings";
import SaveButton from "./SaveButton";

// Nike-style product card: square photo on light grey, then label, title, details, price.
// `index` is kept so existing callers still type-check.
export default function ListingCard({ listing }: { listing: Listing; index?: number }) {
  const badge = priceBadge(listing.price, listing.marketLow, listing.marketHigh);
  return (
    // A thin line under each item separates the rows (grid items stretch, so the lines line up).
    // The line sits outside the part that lifts on hover, so it stays put.
    <div className="reveal border-b border-line-strong/40 pb-6">
      <div className="group lift relative">
        {!listing.sample && <SaveButton listingId={listing.id} className="absolute top-3 right-3 z-10" />}
        <Link href={`/product/${listing.id}`} className="flex flex-col">
          <div className="aspect-square w-full overflow-hidden bg-surface">
            {listing.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={listing.photoUrl}
                alt=""
                className="h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-fg-muted/60">
                <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="14" rx="1" />
                  <circle cx="9" cy="10" r="1.6" />
                  <path d="M21 16l-5-5-8 8" />
                </svg>
              </div>
            )}
          </div>
          <div className="flex flex-col pt-4 text-base leading-[1.55]">
            <span className={`tone-${badge.tone} font-semibold`}>{badge.label}</span>
            <span className="line-clamp-2 font-semibold text-fg group-hover:underline">{listing.title}</span>
            <span className="text-fg-muted">
              {listing.category} · {listing.condition}
            </span>
            <span className="mt-2 font-medium text-fg">฿{formatBaht(listing.price)}</span>
          </div>
        </Link>
      </div>
    </div>
  );
}

// Placeholder shown while listings load: the card's shape with a soft shimmer.
export function ListingCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      <div className="shimmer aspect-square" />
      <div className="shimmer mt-1 h-4 w-3/4 rounded" />
      <div className="shimmer h-4 w-1/3 rounded" />
    </div>
  );
}
