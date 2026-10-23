"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { DEMO_ME, SAMPLE_SELLER, useActor, useCommunity, useVerified } from "@/lib/community";
import { useProfile, useSellerListings, type PublicProfile } from "@/lib/data";
import { ratingSummary } from "@/lib/sellerRules";
import Breadcrumb from "@/components/Breadcrumb";
import ListingCard from "@/components/ListingCard";
import { Avatar, MockNote, Stars, VerifiedBadge, day } from "@/components/CommunityParts";

const SAMPLE_PROFILES: Record<string, PublicProfile> = {
  [SAMPLE_SELLER]: { displayName: "[ร้านตัวอย่าง]", university: "[ชื่อมหาวิทยาลัย]", verified: true, salesCount: 12, joined: "2026-06-01T00:00:00Z" },
  [DEMO_ME]: { displayName: "คุณ (โหมดตัวอย่าง)", university: null, verified: false, salesCount: 2, joined: null },
};

type Tab = "selling" | "sold" | "reviews";

const GRID = "grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6";

function Stat({ label, value, children }: { label: string; value: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border-t-2 border-t-inverse bg-surface p-4">
      <dt className="font-mono text-xs tracking-[0.12em] text-fg-muted uppercase">{label}</dt>
      <dd className="flex flex-wrap items-end gap-2 font-anton text-5xl leading-none tabular-nums">
        {value}
        {children}
      </dd>
    </div>
  );
}

export default function ShopView() {
  const { id } = useParams<{ id: string }>();
  const { actor } = useActor();
  const profile = useProfile(id, SAMPLE_PROFILES[id]);
  const listings = useSellerListings(id, SAMPLE_SELLER);
  const { reviews, ready } = useCommunity();
  const { verified } = useVerified(id);
  const [tab, setTab] = useState<Tab>("selling");

  if (profile === undefined || listings === null || !ready) return <main className="page-width min-h-[60vh] pt-8" />;
  if (profile === null)
    return (
      <main className="page-width flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="type-h1">ไม่พบร้านค้านี้</h1>
        <Link href="/" className="btn-solid">
          กลับหน้าแรก
        </Link>
      </main>
    );

  const isOwner = actor?.id === id;
  const isVerified = profile.verified || verified;
  const selling = listings.filter((l) => (l.status ?? "active") === "active" || l.status === "reserved");
  const sold = listings.filter((l) => l.status === "sold");
  const mine = reviews.filter((r) => r.sellerId === id);
  const rating = ratingSummary(mine.map((r) => r.rating));
  const TABS: { id: Tab; label: string }[] = [
    { id: "selling", label: `กำลังขาย (${selling.length})` },
    { id: "sold", label: `ขายแล้ว (${sold.length})` },
    { id: "reviews", label: `รีวิว (${rating.count})` },
  ];

  // Scoped "digital dashboard" look (dark, neon lime, big numerals) for this page only.
  return (
    <div className="shop-neon min-h-[calc(100vh-4rem)]">
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <Breadcrumb items={[{ label: "ร้านค้า" }, { label: profile.displayName }]} />
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={profile.displayName} size={72} />
          <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
            <h1 className="type-h1">{profile.displayName}</h1>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
              <VerifiedBadge verified={isVerified} />
              {profile.university && <span>{profile.university}</span>}
              {profile.joined && <span>เข้าร่วม {day(profile.joined)}</span>}
              {id === SAMPLE_SELLER && <span>ร้านตัวอย่าง</span>}
            </p>
          </div>
          {isOwner && (
            <Link href="/seller" className="btn-solid">
              จัดการร้านของฉัน
            </Link>
          )}
        </div>
        {!isVerified && (
          <p className="rounded-2xl bg-surface p-4 text-sm">
            {isOwner ? (
              <>
                ร้านของคุณยังไม่ได้ยืนยันตัวตน ผู้ซื้อจะเห็นป้ายนี้ ·{" "}
                <Link href="/seller/verify" className="font-semibold underline underline-offset-2">
                  ยืนยันตัวตนเพื่อเปิดร้าน
                </Link>
              </>
            ) : (
              "ผู้ขายรายนี้ยังไม่ได้ยืนยันตัวตน ซื้อได้ตามปกติ เงินยังถูกกักไว้จนคุณได้รับของ"
            )}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="ขายสำเร็จ" value={`${profile.salesCount} ครั้ง`} />
        <Stat label="คะแนน" value={rating.count ? rating.average.toFixed(1) : "-"}>
          {rating.count > 0 && <Stars value={rating.average} />}
        </Stat>
        <Stat label="รีวิว" value={`${rating.count}`} />
        <Stat label="กำลังขาย" value={`${selling.length} ชิ้น`} />
      </dl>

      <div role="group" aria-label="ส่วนของร้าน" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`${tab === t.id ? "btn-solid" : "btn-outline"} min-h-11 px-4 text-sm`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "selling" &&
        (selling.length ? (
          <div className={GRID}>
            {selling.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ตอนนี้ยังไม่มีของที่กำลังขาย</p>
        ))}

      {tab === "sold" &&
        (sold.length ? (
          <div className={GRID}>
            {sold.map((l) => (
              <div key={l.id} className="relative opacity-70">
                <span className="absolute top-3 left-3 z-10 rounded-full bg-inverse px-2 text-xs font-semibold text-on-inverse">ขายแล้ว</span>
                <ListingCard listing={l} />
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ยังไม่มีของที่ขายออก</p>
        ))}

      {tab === "reviews" && (
        <div className="grid-12 items-start gap-y-6">
          <section aria-label="สรุปคะแนน" className="col-span-full flex flex-col gap-4 rounded-2xl bg-surface p-6 lg:col-span-4">
            <p className="flex items-end gap-2">
              <span className="text-5xl font-semibold tabular-nums">{rating.count ? rating.average.toFixed(1) : "-"}</span>
              <span className="pb-2 text-fg-muted">จาก 5</span>
            </p>
            {rating.count > 0 && <Stars value={rating.average} size={20} />}
            <ul className="flex flex-col gap-2 text-sm">
              {[5, 4, 3, 2, 1].map((n) => {
                const c = rating.byStar[n - 1];
                return (
                  <li key={n} className="flex items-center gap-2">
                    <span className="w-10 flex-none">{n} ดาว</span>
                    <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-page">
                      <span className="block h-full bg-accent" style={{ width: `${rating.count ? (c / rating.count) * 100 : 0}%` }} />
                    </span>
                    <span className="w-6 flex-none text-right tabular-nums">{c}</span>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-fg-muted">รีวิวได้เฉพาะผู้ซื้อที่ยืนยันรับของแล้ว 1 คำสั่งซื้อต่อ 1 รีวิว</p>
          </section>
          <div className="col-span-full flex flex-col gap-4 lg:col-span-8">
            {mine.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {mine.map((r) => (
                  <li key={r.id} className="flex flex-col gap-2 py-4">
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Stars value={r.rating} />
                      <b className="font-semibold">{r.buyerName}</b>
                      <span className="text-sm text-fg-muted">{day(r.createdAt)}</span>
                      {r.sample && <span className="text-xs text-fg-muted">ตัวอย่าง</span>}
                    </span>
                    {r.text && <p>{r.text}</p>}
                    <p className="text-sm text-fg-muted">ซื้อ: {r.listingTitle}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ยังไม่มีรีวิว</p>
            )}
          </div>
        </div>
      )}

      <MockNote />
    </main>
    </div>
  );
}
