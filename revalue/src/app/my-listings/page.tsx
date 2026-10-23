"use client";

import Link from "next/link";
import { useState } from "react";
import { updateMyListing, useMyListings, useUser } from "@/lib/data";
import { formatBaht, priceBadge, type Listing } from "@/lib/listings";
import { getSupabase } from "@/lib/supabase/client";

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
    <li className="glass flex flex-wrap items-center gap-4 rounded-3xl p-3.5">
      {listing.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={listing.photoUrl} alt="" className="h-20 w-20 flex-none rounded-2xl object-cover" />
      ) : (
        <div className="flex h-20 w-20 flex-none items-center justify-center rounded-2xl bg-white/10 text-[11px] text-muted">[รูป]</div>
      )}
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
        <Link href={`/product/${listing.id}`} className="font-semibold text-white hover:underline">
          {listing.title}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-lg font-bold text-white">{formatBaht(listing.price)} บาท</span>
          <span className={`badge badge-${badge.tone}`}>{badge.label}</span>
          <span className={`badge badge-${status.tone}`}>{status.label}</span>
        </div>
        {error && <p className="text-sm text-[#ffb8aa]">{error}</p>}
      </div>

      {active && !editing && !confirmRemove && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-glass" onClick={() => setEditing(true)}>
            แก้ราคา
          </button>
          <button type="button" className="btn-glass" onClick={() => setConfirmRemove(true)}>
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
          <span className="text-sm text-muted">ตลาด {formatBaht(listing.marketLow)}–{formatBaht(listing.marketHigh)}</span>
          <button type="submit" className="btn-gold">
            บันทึก
          </button>
          <button type="button" className="btn-glass" onClick={() => setEditing(false)}>
            ยกเลิก
          </button>
        </form>
      )}

      {confirmRemove && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-[#ffd6cf]">ลบประกาศนี้?</span>
          <button type="button" className="btn-glass border-[rgba(255,150,130,0.6)] text-[#ffb8aa]" onClick={() => run({ status: "removed" })}>
            ยืนยันลบ
          </button>
          <button type="button" className="btn-glass" onClick={() => setConfirmRemove(false)}>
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
    body = <div className="glass rounded-3xl p-8 text-center text-[#d5dce6]">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (ready && !user) {
    body = (
      <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
        <p className="text-white">เข้าสู่ระบบเพื่อดูประกาศของคุณ</p>
        <Link href="/login?next=/my-listings" className="btn-gold">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (listings === null) {
    body = <div className="min-h-40" />;
  } else if (!listings.length) {
    body = (
      <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
        <p className="text-white">คุณยังไม่มีประกาศ</p>
        <Link href="/sell" className="btn-gold">
          ลงขายด้วยรูปเดียว
        </Link>
      </div>
    );
  } else {
    body = (
      <ul className="flex flex-col gap-3">
        {listings.map((l) => (
          <MyListingRow key={l.id} listing={l} onChanged={reload} />
        ))}
      </ul>
    );
  }

  return (
    <main className="mx-auto flex max-w-[900px] flex-col gap-5 px-[clamp(12px,3vw,32px)] pt-7 pb-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[clamp(26px,3.6vw,40px)] font-bold text-white">ประกาศของฉัน</h1>
        <Link href="/sell" className="btn-gold">
          + ลงขายเพิ่ม
        </Link>
      </div>
      {body}
    </main>
  );
}
