"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ListingCard from "./ListingCard";
import { useListings } from "@/lib/data";
import { CATEGORIES, formatBaht, type Listing } from "@/lib/listings";

type Filters = {
  keywords: string[];
  category: string | null;
  maxPrice: number | null;
  minWeightKg: number | null;
};

function matches(l: Listing, f: Filters) {
  if (f.category && l.category !== f.category) return false;
  if (f.maxPrice != null && l.price > f.maxPrice) return false;
  if (f.minWeightKg != null && (l.weightKg ?? 0) < f.minWeightKg) return false;
  if (f.keywords.length) {
    const text = `${l.title} ${l.description} ${l.category}`;
    if (!f.keywords.some((k) => text.includes(k))) return false;
  }
  return true;
}

// How far a price sits from the middle of its market range (0 = right in the middle).
const fairness = (l: Listing) => Math.abs(l.price - (l.marketLow + l.marketHigh) / 2) / Math.max(1, l.marketHigh);

const SORTS = {
  newest: { label: "ใหม่ล่าสุด", apply: (ls: Listing[]) => ls }, // already newest-first from the database
  priceAsc: { label: "ราคาต่ำ → สูง", apply: (ls: Listing[]) => ls.sort((a, b) => a.price - b.price) },
  priceDesc: { label: "ราคาสูง → ต่ำ", apply: (ls: Listing[]) => ls.sort((a, b) => b.price - a.price) },
  fair: { label: "ราคาคุ้มที่สุด", apply: (ls: Listing[]) => ls.sort((a, b) => fairness(a) - fairness(b)) },
} satisfies Record<string, { label: string; apply: (ls: Listing[]) => Listing[] }>;
type SortKey = keyof typeof SORTS;

export default function Marketplace({ q, category }: { q: string; category: string | null }) {
  const { listings, error, demo } = useListings();
  const all = listings ?? [];
  // The parsed filters for the query they were parsed from; stale results are ignored.
  const [result, setResult] = useState<{ q: string; filters: Filters; ai: boolean } | null>(null);

  useEffect(() => {
    if (!q) return;
    let cancelled = false;
    fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }) })
      .then((r) => r.json())
      .then((d: { filters: Filters; ai: boolean }) => !cancelled && setResult({ q, filters: d.filters, ai: d.ai }))
      .catch(
        () =>
          !cancelled &&
          setResult({ q, ai: false, filters: { keywords: q.split(/\s+/), category: null, maxPrice: null, minWeightKg: null } }),
      );
    return () => {
      cancelled = true;
    };
  }, [q]);

  const current = q && result?.q === q ? result : null;
  const filters = current?.filters ?? null;
  const ai = current?.ai ?? false;
  const loading = (Boolean(q) && !current) || listings === null;

  const shown = all.filter((l) => (!category || l.category === category) && (!filters || matches(l, filters)));
  const [sort, setSort] = useState<SortKey>("newest");
  const sorted = SORTS[sort].apply([...shown]);

  const chips: string[] = [];
  if (filters) {
    if (filters.keywords.length) chips.push(`คำค้น: ${filters.keywords.join(", ")}`);
    if (filters.category) chips.push(`หมวด: ${filters.category}`);
    if (filters.maxPrice != null) chips.push(`งบไม่เกิน ${formatBaht(filters.maxPrice)} บาท`);
    if (filters.minWeightKg != null) chips.push(`น้ำหนัก ${filters.minWeightKg} กก. ขึ้นไป`);
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Link href={q ? `/?q=${encodeURIComponent(q)}` : "/"} className={category ? "btn-glass" : "btn-gold"}>
          ทั้งหมด
        </Link>
        {CATEGORIES.map((c) => {
          const params = new URLSearchParams();
          if (q) params.set("q", q);
          params.set("cat", c);
          return (
            <Link key={c} href={`/?${params}`} className={category === c ? "btn-gold" : "btn-glass"}>
              {c}
            </Link>
          );
        })}
      </div>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h2 className="font-display text-[clamp(20px,2.4vw,28px)] font-semibold text-white">
              {q ? `ผลการค้นหา “${q}”` : "ใกล้คุณใน [ชื่อมหาวิทยาลัย]"}
            </h2>
            <span className="text-sm text-muted">
              {listings ? `${shown.length} รายการ · ` : ""}ป้ายราคาเทียบกับช่วงราคาตลาด (AI ประมาณการ)
            </span>
          </div>
          <label className="flex items-center gap-2 text-sm whitespace-nowrap text-muted">
            เรียงตาม
            <select className="field w-auto min-w-40" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              {Object.entries(SORTS).map(([key, s]) => (
                <option key={key} value={key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {demo && (
          <p className="rounded-2xl bg-[rgba(228,176,40,0.14)] px-3.5 py-2.5 text-sm text-[#f6e7b8]">
            โหมดตัวอย่าง: ยังไม่ได้เชื่อมต่อฐานข้อมูล จึงแสดงประกาศตัวอย่าง (ดู SETUP.md)
          </p>
        )}
        {error && <p className="rounded-2xl bg-[rgba(255,120,100,0.15)] px-3.5 py-2.5 text-sm text-[#ffd6cf]">{error}</p>}

        {q && (
          <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
            {loading ? (
              <span className="text-muted">AI กำลังอ่านสิ่งที่คุณอยากได้…</span>
            ) : (
              <>
                <span className="text-gold-soft">{ai ? "AI เข้าใจว่า:" : "ค้นหาด้วย:"}</span>
                {chips.map((c) => (
                  <span key={c} className="badge badge-neutral">
                    {c}
                  </span>
                ))}
              </>
            )}
          </div>
        )}

        {loading && !shown.length ? (
          <div aria-hidden="true" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-3.5">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="glass flex animate-pulse flex-col gap-2 rounded-3xl p-2 pb-3.5 motion-reduce:animate-none">
                <div className="aspect-square rounded-[18px] bg-white/10" />
                <div className="mx-1.5 h-3.5 w-3/4 rounded bg-white/10" />
                <div className="mx-1.5 h-4 w-1/2 rounded bg-white/15" />
              </div>
            ))}
          </div>
        ) : shown.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-3.5">
            {sorted.map((l, i) => (
              <ListingCard key={l.id} listing={l} index={i} />
            ))}
          </div>
        ) : (
          !loading && (
            <div className="glass rounded-3xl p-6 text-center text-muted">
              {all.length ? "ยังไม่พบสินค้าที่ตรงกับที่คุณหา ลองเปลี่ยนคำค้นหรือเพิ่มงบดูนะ" : "ยังไม่มีประกาศ เป็นคนแรกที่ลงขายเลย!"}
            </div>
          )
        )}
      </section>
    </>
  );
}
