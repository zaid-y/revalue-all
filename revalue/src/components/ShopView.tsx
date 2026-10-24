"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DEMO_ME, SAMPLE_SELLER, useActor, useCommunity, useVerified } from "@/lib/community";
import { useProfile, useSellerListings, type PublicProfile } from "@/lib/data";
import { formatBaht, priceBadge, type Listing } from "@/lib/listings";
import { ratingSummary } from "@/lib/sellerRules";
import Breadcrumb from "@/components/Breadcrumb";
import ListingCard from "@/components/ListingCard";
import { ShopClosed } from "@/components/VerifyGate";
import { Avatar, MockNote, Stars, day } from "@/components/CommunityParts";

const SAMPLE_PROFILES: Record<string, PublicProfile> = {
  [SAMPLE_SELLER]: { displayName: "[ร้านตัวอย่าง]", university: "[ชื่อมหาวิทยาลัย]", verified: true, salesCount: 12, joined: "2026-06-01T00:00:00Z" },
  [DEMO_ME]: { displayName: "คุณ (โหมดตัวอย่าง)", university: null, verified: false, salesCount: 2, joined: null },
};

type Tab = "items" | "sold" | "reviews" | "about";

const PinIcon = () => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
    <circle cx="12" cy="9" r="2.5" />
  </svg>
);

const NoPhoto = () => (
  <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="5" width="18" height="14" rx="1" />
    <circle cx="9" cy="10" r="2" />
    <path d="M21 16l-5-5-8 8" />
  </svg>
);

// The owner's cover photo from the seller hub (kept in this browser for now).
function useCover(sellerId: string) {
  const [cover, setCover] = useState<string | null>(null);
  useEffect(() => {
    try {
      const v = localStorage.getItem(`revalue.hubCover.${sellerId}`);
      queueMicrotask(() => setCover(v));
    } catch {}
  }, [sellerId]);
  return cover;
}

// Most-listed categories first.
function topCategories(listings: Listing[], n: number) {
  const count = new Map<string, number>();
  for (const l of listings) count.set(l.category, (count.get(l.category) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([c]) => c);
}

// Product card for the right-hand list: photo, title, price, price check.
function ItemRow({ l }: { l: Listing }) {
  const badge = priceBadge(l.price, l.marketLow, l.marketHigh);
  return (
    <li>
      <Link href={`/product/${l.id}`} className="flex items-center gap-4 rounded-2xl border border-line bg-page p-2 hover:border-fg">
        <span className="flex h-24 w-28 flex-none items-center justify-center overflow-hidden rounded-xl bg-surface text-fg-muted">
          {l.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={l.photoUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <NoPhoto />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 pr-2">
          <b className="truncate font-semibold">{l.title}</b>
          <span className="flex flex-wrap items-center gap-x-2 text-sm">
            <b className="tabular-nums">฿{formatBaht(l.price)}</b>
            <span className="text-fg-muted">· {l.condition}</span>
            {l.status === "reserved" && <span className="tone-high">· มีคนกำลังซื้อ</span>}
          </span>
          <span className={`tone-${badge.tone} text-xs font-semibold`}>{badge.label}</span>
        </span>
      </Link>
    </li>
  );
}

export default function ShopView() {
  const { id } = useParams<{ id: string }>();
  const { actor } = useActor();
  const profile = useProfile(id, SAMPLE_PROFILES[id]);
  const listings = useSellerListings(id, SAMPLE_SELLER);
  const { reviews, ready } = useCommunity();
  const { verified, request } = useVerified(id);
  const cover = useCover(id);
  const [tab, setTab] = useState<Tab>("items");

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
  // No shop until the seller is verified.
  if (!isVerified) return <ShopClosed isOwner={isOwner} request={request} />;

  const selling = listings.filter((l) => (l.status ?? "active") === "active" || l.status === "reserved");
  const sold = listings.filter((l) => l.status === "sold");
  const mine = reviews.filter((r) => r.sellerId === id);
  const rating = ratingSummary(mine.map((r) => r.rating));
  const cats = topCategories(listings, 3);
  const gallery = selling.filter((l) => l.photoUrl).slice(0, 6);
  // A one-line intro from facts we have, not invented copy.
  const intro = cats.length
    ? `ขาย${cats.join(" · ")} มือสอง${profile.salesCount ? ` ขายสำเร็จแล้ว ${profile.salesCount} ครั้ง` : ""} ทุกชิ้นจ่ายผ่านระบบกักเงินของ ReValue`
    : "ทุกชิ้นจ่ายผ่านระบบกักเงินของ ReValue เงินถึงผู้ขายเมื่อคุณได้รับของ";

  const TABS: { id: Tab; label: string }[] = [
    { id: "items", label: `สินค้า (${selling.length})` },
    { id: "sold", label: `ขายแล้ว (${sold.length})` },
    { id: "reviews", label: `รีวิว (${rating.count})` },
    { id: "about", label: "เกี่ยวกับ" },
  ];

  return (
    <main className="page-width flex flex-col gap-6 pt-8 pb-16">
      <Breadcrumb items={[{ label: "ร้านค้า" }, { label: profile.displayName }]} />

      <section aria-labelledby="shop-name" className="flex flex-col gap-6 rounded-3xl border border-line bg-surface p-6 lg:p-8">
        <p className="text-sm text-fg-muted">โปรไฟล์ร้าน {profile.displayName}</p>

        <div className="grid-12 items-start gap-y-6">
          {/* Who */}
          <div className="col-span-full flex flex-col gap-4 lg:col-span-6">
            <div className="flex items-center gap-4">
              <span className="relative flex-none">
                <Avatar name={profile.displayName} size={88} />
                <span
                  className="absolute right-1 bottom-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-[var(--tone-fair)] text-page"
                  title="ยืนยันตัวตนแล้ว"
                >
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                </span>
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <h1 id="shop-name" className="type-h1">
                  {profile.displayName}
                </h1>
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-fg-muted">
                  <span className="tone-fair font-semibold">ยืนยันตัวตนแล้ว</span>
                  {profile.joined && <span>· เข้าร่วม {day(profile.joined)}</span>}
                  {id === SAMPLE_SELLER && <span>· ร้านตัวอย่าง</span>}
                </p>
              </div>
            </div>

            <p className="text-fg-muted">{intro}</p>

            <dl className="grid w-full max-w-[480px] grid-cols-4 divide-x divide-line rounded-2xl border border-line bg-page py-4 text-center">
              <div className="flex flex-col-reverse gap-1 px-2">
                <dt className="text-xs text-fg-muted">ขายสำเร็จ</dt>
                <dd className="text-xl font-bold tabular-nums">{profile.salesCount}</dd>
              </div>
              <div className="flex flex-col-reverse gap-1 px-2">
                <dt className="text-xs text-fg-muted">กำลังขาย</dt>
                <dd className="text-xl font-bold tabular-nums">{selling.length}</dd>
              </div>
              <div className="flex flex-col-reverse gap-1 px-2">
                <dt className="text-xs text-fg-muted">รีวิว</dt>
                <dd className="text-xl font-bold tabular-nums">{rating.count}</dd>
              </div>
              <div className="flex flex-col-reverse gap-1 px-2">
                <dt className="text-xs text-fg-muted">คะแนน</dt>
                <dd className="text-xl font-bold tabular-nums">{rating.count ? `★${rating.average.toFixed(1)}` : "-"}</dd>
              </div>
            </dl>

            {isOwner && (
              <Link href="/seller" className="btn-solid self-start">
                จัดการร้านของฉัน
              </Link>
            )}
          </div>

          {/* Cover, what they sell, where */}
          <div className="col-span-full flex flex-col gap-4 lg:col-span-6">
            <div
              className="hub-cover relative h-44 overflow-hidden rounded-2xl bg-cover bg-center"
              style={cover ? { backgroundImage: `url(${cover})` } : undefined}
            >
              {!cover && (
                <span aria-hidden="true" className="font-anton absolute inset-0 flex flex-col justify-center pl-8 text-5xl leading-[0.9] text-white/90 uppercase select-none">
                  <span className="text-transparent [-webkit-text-stroke:1px_rgba(255,255,255,0.55)]">ReValue</span>
                  <span>Second hand</span>
                  <span className="text-transparent [-webkit-text-stroke:1px_rgba(255,255,255,0.55)]">Shop</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {cats.map((c) => (
                <Link key={c} href={`/?cat=${encodeURIComponent(c)}#listings`} className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-page px-4 text-sm hover:border-fg">
                  {c}
                </Link>
              ))}
              {profile.university && (
                <span className="ml-auto inline-flex items-center gap-1 text-sm text-fg-muted">
                  <PinIcon />
                  {profile.university}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div role="tablist" aria-label="ส่วนของร้าน" className="no-scrollbar -mb-px flex gap-2 overflow-x-auto border-b border-line">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-12 flex-none border-b-2 px-4 font-semibold whitespace-nowrap transition-colors ${
                tab === t.id ? "border-fg text-fg" : "border-transparent text-fg-muted hover:text-fg"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Items: photo gallery on the left, the list with prices on the right */}
        {tab === "items" &&
          (selling.length ? (
            <div className="grid-12 items-start gap-y-6">
              <div className="col-span-full columns-2 gap-4 sm:columns-3 lg:col-span-7 [&>*]:mb-4">
                {(gallery.length ? gallery : selling.slice(0, 6)).map((l, i) => (
                  <Link
                    key={l.id}
                    href={`/product/${l.id}`}
                    className={`group relative block break-inside-avoid overflow-hidden rounded-2xl bg-page ${i % 3 === 1 ? "aspect-[3/4]" : "aspect-square"}`}
                  >
                    {l.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.photoUrl} alt={l.title} className="h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]" loading="lazy" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-fg-muted">
                        <span className="sr-only">{l.title}</span>
                        <NoPhoto />
                      </span>
                    )}
                    <span className="absolute inset-x-2 bottom-2 rounded-full bg-[rgba(17,17,17,0.75)] px-3 py-1 text-xs font-semibold text-white">฿{formatBaht(l.price)}</span>
                  </Link>
                ))}
              </div>
              <div className="col-span-full flex flex-col gap-4 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h2 className="type-h3">กำลังขาย</h2>
                  <span className="text-sm text-fg-muted">{selling.length} ชิ้น</span>
                </div>
                <ul className="flex flex-col gap-2">
                  {selling.map((l) => (
                    <ItemRow key={l.id} l={l} />
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center text-fg-muted">ตอนนี้ยังไม่มีของที่กำลังขาย</p>
          ))}

        {tab === "sold" &&
          (sold.length ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
              {sold.map((l) => (
                <div key={l.id} className="relative opacity-75">
                  <span className="absolute top-3 left-3 z-10 rounded-full bg-inverse px-2 text-xs font-semibold text-on-inverse">ขายแล้ว</span>
                  <ListingCard listing={l} />
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center text-fg-muted">ยังไม่มีของที่ขายออก</p>
          ))}

        {tab === "reviews" && (
          <div className="grid-12 items-start gap-y-6">
            <section aria-label="สรุปคะแนน" className="col-span-full flex flex-col gap-4 rounded-2xl bg-page p-6 lg:col-span-4">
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
                      <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
                        <span className="block h-full bg-accent" style={{ width: `${rating.count ? (c / rating.count) * 100 : 0}%` }} />
                      </span>
                      <span className="w-6 flex-none text-right tabular-nums">{c}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-fg-muted">รีวิวได้เฉพาะผู้ซื้อที่ยืนยันรับของแล้ว 1 คำสั่งซื้อต่อ 1 รีวิว</p>
            </section>
            <div className="col-span-full lg:col-span-8">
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
                <p className="rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center text-fg-muted">ยังไม่มีรีวิว</p>
              )}
            </div>
          </div>
        )}

        {tab === "about" && (
          <div className="grid-12 items-start gap-y-6">
            <dl className="col-span-full grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl bg-page p-6 text-sm lg:col-span-7">
              <dt className="text-fg-muted">สถานะ</dt>
              <dd className="tone-fair font-semibold">ยืนยันตัวตนด้วยบัตรประชาชนแล้ว</dd>
              {profile.university && (
                <>
                  <dt className="text-fg-muted">มหาวิทยาลัย</dt>
                  <dd>{profile.university}</dd>
                </>
              )}
              {profile.joined && (
                <>
                  <dt className="text-fg-muted">เข้าร่วม</dt>
                  <dd>{day(profile.joined)}</dd>
                </>
              )}
              <dt className="text-fg-muted">ขายสำเร็จ</dt>
              <dd>{profile.salesCount} ครั้ง</dd>
              {cats.length > 0 && (
                <>
                  <dt className="text-fg-muted">ขายหมวด</dt>
                  <dd>{cats.join(", ")}</dd>
                </>
              )}
            </dl>
            <div className="col-span-full flex flex-col gap-2 rounded-2xl border border-line p-6 text-sm lg:col-span-5">
              <h2 className="type-h3">ซื้อกับร้านนี้ปลอดภัยอย่างไร</h2>
              <ul className="list-disc space-y-1 pl-6">
                <li>จ่ายในระบบ เงินถูกกักไว้จนคุณยืนยันรับของ</li>
                <li>ผู้ขายยืนยันส่งของพร้อมรูปพัสดุในแชต</li>
                <li>มีปัญหา เปิดเคสหรือแจ้งทีมซัพพอร์ตได้</li>
              </ul>
            </div>
          </div>
        )}
      </section>

      <MockNote />
    </main>
  );
}
