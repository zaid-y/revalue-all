"use client";

import Link from "next/link";
import { useState } from "react";
import { updateMyListing, useMyListings, useUser } from "@/lib/data";
import { formatBaht, priceBadge, type Listing } from "@/lib/listings";
import { getSupabase } from "@/lib/supabase/client";
import Breadcrumb from "@/components/Breadcrumb";

const STATUS_LABEL: Record<NonNullable<Listing["status"]>, { label: string; tone: string }> = {
  active: { label: "กำลังขาย", tone: "fair" },
  reserved: { label: "มีคนกำลังซื้อ", tone: "high" },
  sold: { label: "ขายแล้ว", tone: "neutral" },
  removed: { label: "ลบแล้ว", tone: "neutral" },
};

function MyListingRow({ listing, onChanged }: { listing: Listing; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(String(listing.price));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = STATUS_LABEL[listing.status ?? "active"];
  const badge = priceBadge(listing.price, listing.marketLow, listing.marketHigh);
  const active = listing.status === "active";

  const run = async (fields: { price?: number; status?: "removed" }) => {
    setError(null);
    try {
      await updateMyListing(listing.id, fields);
      setEditing(false);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-4 border-b border-line py-6 first:pt-0">
      {listing.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={listing.photoUrl} alt="" className="h-24 w-24 flex-none rounded-lg bg-surface object-cover" />
      ) : (
        <div className="flex h-24 w-24 flex-none items-center justify-center rounded-lg bg-surface text-xs text-fg-muted">ไม่มีรูป</div>
      )}
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
        <Link href={`/product/${listing.id}`} className="font-semibold hover:underline">
          {listing.title}
        </Link>
        <span className="text-lg font-semibold">฿{formatBaht(listing.price)}</span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold">
          <span className={`tone-${status.tone}`}>{status.label}</span>
          <span aria-hidden="true" className="text-line-strong">
            ·
          </span>
          <span className={`tone-${badge.tone}`}>{badge.label}</span>
        </div>
        {error && <p className="tone-warn text-sm">{error}</p>}
      </div>

      {active && !editing && !confirmRemove && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline min-h-10 px-4 text-sm" onClick={() => setEditing(true)}>
            แก้ราคา
          </button>
          <button type="button" className="btn-outline min-h-10 px-4 text-sm" onClick={() => setConfirmRemove(true)}>
            ลบประกาศ
          </button>
        </div>
      )}

      {editing && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Math.round(Number(price));
            if (!Number.isFinite(n) || n < 20 || n > 200000) return setError("ราคาต้องอยู่ระหว่าง 20–200,000 บาท");
            run({ price: n });
          }}
        >
          <label htmlFor={`price-${listing.id}`} className="sr-only">
            ราคาใหม่
          </label>
          <input id={`price-${listing.id}`} className="field w-32" type="number" inputMode="numeric" min={20} max={200000} value={price} onChange={(e) => setPrice(e.target.value)} />
          <span className="text-sm text-fg-muted">
            ตลาด ฿{formatBaht(listing.marketLow)}–฿{formatBaht(listing.marketHigh)}
          </span>
          <button type="submit" className="btn-solid min-h-10 px-4 text-sm">
            บันทึก
          </button>
          <button type="button" className="btn-outline min-h-10 px-4 text-sm" onClick={() => setEditing(false)}>
            ยกเลิก
          </button>
        </form>
      )}

      {confirmRemove && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="tone-warn text-sm font-semibold">ลบประกาศนี้?</span>
          <button
            type="button"
            className="btn-outline min-h-10 border-tone-warn px-4 text-sm text-tone-warn hover:bg-tone-warn hover:text-page"
            onClick={() => run({ status: "removed" })}
          >
            ยืนยันลบ
          </button>
          <button type="button" className="btn-outline min-h-10 px-4 text-sm" onClick={() => setConfirmRemove(false)}>
            ยกเลิก
          </button>
        </div>
      )}
    </li>
  );
}

export default function MyListingsPage() {
  const { user, ready } = useUser();
  const { listings, reload } = useMyListings(user?.id);
  const supabase = getSupabase();

  let body: React.ReactNode;
  if (!supabase) {
    body = <div className="rounded-2xl border border-line p-8 text-center text-fg-muted">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (ready && !user) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบเพื่อดูประกาศของคุณ</p>
        <Link href="/login?next=/my-listings" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (listings === null) {
    body = (
      <ul aria-busy="true" className="flex flex-col gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          <li key={i} aria-hidden="true" className="flex items-center gap-4">
            <div className="shimmer h-20 w-20 flex-none rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="shimmer h-4 w-2/3 rounded" />
              <div className="shimmer h-4 w-1/4 rounded" />
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (!listings.length) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">คุณยังไม่มีประกาศ</p>
        <Link href="/sell" className="btn-solid">
          ลงขายด้วยรูปเดียว
        </Link>
      </div>
    );
  } else {
    body = (
      <ul className="flex flex-col">
        {listings.map((l) => (
          <MyListingRow key={l.id} listing={l} onChanged={reload} />
        ))}
      </ul>
    );
  }

  return (
    <main className="page-width pt-8 pb-16">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={[{ label: "ประกาศของฉัน" }]} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="type-h1">ประกาศของฉัน</h1>
            <Link href="/sell" className="btn-solid">
              + ลงขายเพิ่ม
            </Link>
          </div>
        </div>
        {body}
      </div>
    </main>
  );
}
