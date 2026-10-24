"use client";

import Link from "next/link";
import ListingCard, { ListingCardSkeleton } from "@/components/ListingCard";
import { useListings, useListingsByIds, useUser } from "@/lib/data";
import { useSavedIds, useSavedLoaded } from "@/lib/saved";
import { getSupabase } from "@/lib/supabase/client";
import Breadcrumb from "@/components/Breadcrumb";

// One-line notice with a heart, a short text and a button (stacks on phones).
function SlimNotice({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-surface p-4 sm:flex-nowrap sm:px-6">
      <span aria-hidden="true" className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-page">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-fg-muted">{text}</p>
      </div>
      <Link href={href} className="btn-solid w-full sm:w-auto">
        {action}
      </Link>
    </div>
  );
}

export default function SavedPage() {
  const { user, ready } = useUser();
  const ids = useSavedIds(user?.id);
  const savedLoaded = useSavedLoaded(user?.id);
  const byIds = useListingsByIds([...ids]);
  // Still loading until both the saved list and its listings are in.
  const listings = savedLoaded ? byIds : null;
  // Keep the order fixed and drop an item as soon as its heart is turned off.
  const shown = (listings ?? []).filter((l) => ids.has(l.id));
  const { listings: all } = useListings();
  const suggest = (ready && !user) || (listings !== null && !shown.length);
  const suggestions = (all ?? []).filter((l) => (l.status ?? "active") === "active").slice(0, 8);

  let body: React.ReactNode;
  if (!getSupabase()) {
    body = <div className="rounded-2xl border border-line p-8 text-center text-fg-muted">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (ready && !user) {
    body = (
      <SlimNotice title="เข้าสู่ระบบเพื่อดูของที่บันทึกไว้" text="ของที่กดหัวใจไว้จะเก็บไว้ในบัญชีของคุณ" href="/login?next=/saved" action="เข้าสู่ระบบ" />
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
    // A slim bar, not a big empty box: the suggestions below fill the page.
    body = <SlimNotice title="ยังไม่มีของที่บันทึกไว้" text="กดรูปหัวใจบนประกาศที่สนใจ แล้วกลับมาดูที่นี่ได้" href="/#listings" action="ไปเลือกของ" />;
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
      {/* Nothing saved (or signed out): suggest items so the page isn't empty. */}
      {suggest && suggestions.length > 0 && (
        <section aria-labelledby="suggest-title" className="flex flex-col gap-6 pt-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="suggest-title" className="type-h2">
              สินค้าที่คุณอาจสนใจ
            </h2>
            <Link href="/#listings" className="text-sm font-medium underline-offset-4 hover:underline">
              ดูทั้งหมด
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-y-12 lg:grid-cols-4 lg:gap-x-6">
            {suggestions.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
