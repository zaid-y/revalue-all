import Link from "next/link";
import { formatBaht, priceBadge, type Listing } from "@/lib/listings";
import SaveButton from "./SaveButton";
import Tilt from "./Tilt";

export default function ListingCard({ listing, index = 0 }: { listing: Listing; index?: number }) {
  const badge = priceBadge(listing.price, listing.marketLow, listing.marketHigh);
  return (
    <Tilt max={12}>
      {!listing.sample && <SaveButton listingId={listing.id} className="absolute top-3.5 right-3.5 z-10" />}
      <Link
        href={`/product/${listing.id}`}
        style={{ animationDelay: `${Math.min(index, 10) * 50}ms` }}
        className="rise-in glass flex h-full flex-col gap-1.5 rounded-3xl p-2 pb-3.5 transition hover:bg-white/12 hover:shadow-[0_24px_50px_rgba(0,0,0,0.35)]"
      >
        {listing.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={listing.photoUrl} alt="" className="aspect-square w-full rounded-[18px] object-cover" loading="lazy" />
        ) : (
          <div className="flex aspect-square items-center justify-center rounded-[18px] bg-[linear-gradient(160deg,rgba(255,255,255,0.16),rgba(255,255,255,0.04))] text-xs text-muted">
            [รูปสินค้า]
          </div>
        )}
        <span className="px-1.5 text-sm text-white">{listing.title}</span>
        <span className="font-display px-1.5 text-lg font-bold text-white">{formatBaht(listing.price)} บาท</span>
        <span className={`badge badge-${badge.tone} mx-1.5 self-start`}>{badge.label}</span>
      </Link>
    </Tilt>
  );
}
