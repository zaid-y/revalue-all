"use client";

import Link from "next/link";
import ListingCard, { ListingCardSkeleton } from "@/components/ListingCard";
import { useListingsByIds, useUser } from "@/lib/data";
import { useSavedIds } from "@/lib/saved";
import { getSupabase } from "@/lib/supabase/client";
import Breadcrumb from "@/components/Breadcrumb";

export default function SavedPage() {
  const { user, ready } = useUser();
  const ids = useSavedIds(user?.id);
  const listings = useListingsByIds([...ids]);
  // Keep the order fixed and drop an item as soon as its heart is turned off.
  const shown = (listings ?? []).filter((l) => ids.has(l.id));

  let body: React.ReactNode;
  if (!getSupabase()) {
    body = <div className="rounded-2xl border border-line p-8 text-center text-fg-muted">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (ready && !user) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบเพื่อดูของที่บันทึกไว้</p>
        <Link href="/login?next=/saved" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (listings === null) {
    body = (
      <div aria-busy="true" className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-y-12 lg:grid-cols-4 lg:gap-x-6">
        {Array.from({ length: 4 }, (_, i) => (
          <ListingCardSkeleton key={i} />
        ))}
      </div>
    );
  } else if (!shown.length) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">ยังไม่มีของที่บันทึกไว้</p>
        <p className="text-fg-muted">กดรูปหัวใจบนประกาศที่สนใจ แล้วกลับมาดูที่นี่ได้</p>
        <Link href="/" className="btn-solid mt-1">
          ไปเลือกของ
        </Link>
      </div>
    );
  } else {
    body = (
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-y-12 lg:grid-cols-4 lg:gap-x-6">
        {shown.map((l, i) => (
          <ListingCard key={l.id} listing={l} index={i} />
        ))}
      </div>
    );
  }

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "ที่บันทึกไว้" }]} />
        <h1 className="type-h1">
          ที่บันทึกไว้
          {shown.length > 0 && <span className="ml-2 text-fg-muted">({shown.length})</span>}
        </h1>
      </div>
      {body}
    </main>
  );
}
