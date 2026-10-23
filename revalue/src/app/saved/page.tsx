"use client";

import Link from "next/link";
import ListingCard from "@/components/ListingCard";
import { useListingsByIds, useUser } from "@/lib/data";
import { useSavedIds } from "@/lib/saved";
import { getSupabase } from "@/lib/supabase/client";

export default function SavedPage() {
  const { user, ready } = useUser();
  const ids = useSavedIds(user?.id);
  const listings = useListingsByIds([...ids]);
  // Keep the order fixed and drop an item as soon as its heart is turned off.
  const shown = (listings ?? []).filter((l) => ids.has(l.id));

  let body: React.ReactNode;
  if (!getSupabase()) {
    body = <div className="glass rounded-3xl p-8 text-center text-[#d5dce6]">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (ready && !user) {
    body = (
      <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
        <p className="text-white">เข้าสู่ระบบเพื่อดูของที่บันทึกไว้</p>
        <Link href="/login?next=/saved" className="btn-gold">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (listings === null) {
    body = <div className="min-h-40" />;
  } else if (!shown.length) {
    body = (
      <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
        <p className="text-white">ยังไม่มีของที่บันทึกไว้</p>
        <p className="text-sm text-muted">กดรูปหัวใจบนประกาศที่สนใจ แล้วกลับมาดูที่นี่ได้</p>
        <Link href="/" className="btn-gold">
          ไปเลือกของ
        </Link>
      </div>
    );
  } else {
    body = (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-3.5">
        {shown.map((l, i) => (
          <ListingCard key={l.id} listing={l} index={i} />
        ))}
      </div>
    );
  }

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-5 px-[clamp(12px,3vw,32px)] pt-7 pb-14">
      <h1 className="font-display text-[clamp(26px,3.6vw,40px)] font-bold text-white">ที่บันทึกไว้</h1>
      {body}
    </main>
  );
}
