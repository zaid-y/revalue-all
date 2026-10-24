"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { openThread, openThreadForOrder, ratingFor, sellerIdOf, useActor, useCommunity } from "@/lib/community";
import type { SellerOrder } from "@/lib/sellerRules";
import type { Listing } from "@/lib/listings";
import { Stars } from "./CommunityParts";

// "Ask the seller" on the product page: opens (or creates) the chat about this item.
export function ChatWithSeller({ listing, className = "" }: { listing: Listing; className?: string }) {
  const { actor } = useActor();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  if (actor && actor.id === sellerIdOf(listing)) return null;
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className={`btn-outline ${className}`}
        onClick={async () => {
          if (!actor) return router.push(`/login?next=/product/${listing.id}`);
          try {
            router.push(`/chat/${await openThread(listing, actor)}`);
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5h16v11H9l-5 4z" />
        </svg>
        แชตกับผู้ขาย
      </button>
      {error && (
        <p role="alert" className="tone-warn text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

// Seller rating and a link to their shop, under the seller's name.
export function SellerShopLink({ listing }: { listing: Listing }) {
  const { reviews } = useCommunity();
  const id = sellerIdOf(listing);
  const r = ratingFor(reviews, id);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {r.count > 0 ? (
        <span className="flex items-center gap-2">
          <Stars value={r.average} />
          <b>{r.average.toFixed(1)}</b>
          <span className="text-fg-muted">({r.count} รีวิว)</span>
        </span>
      ) : (
        <span className="text-fg-muted">ยังไม่มีรีวิว</span>
      )}
      {/* Unverified sellers have no shop page yet. */}
      {(listing.seller.verified || listing.sample) && (
        <Link href={`/shop/${id}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
          ดูร้านค้า
        </Link>
      )}
    </div>
  );
}

// "Chat" on an order card: talk to the other side, ship or confirm receipt there.
export function ChatForOrder({ order }: { order: SellerOrder }) {
  const { actor } = useActor();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  if (!actor) return null;
  const selling = actor.id === order.seller_id;
  return (
    <>
      <button
        type="button"
        className="btn-outline min-h-11 self-start px-4 text-sm"
        onClick={async () => {
          try {
            router.push(`/chat/${await openThreadForOrder(order, actor)}`);
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        แชตกับ{selling ? "ผู้ซื้อ" : "ผู้ขาย"}
      </button>
      {error && (
        <p role="alert" className="tone-warn text-sm">
          {error}
        </p>
      )}
    </>
  );
}
