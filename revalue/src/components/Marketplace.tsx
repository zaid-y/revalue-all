"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Breadcrumb, { type Crumb } from "./Breadcrumb";
import ListingCard from "./ListingCard";
import { useListings } from "@/lib/data";
import { CATEGORIES, CATEGORY_GROUPS, formatBaht, type Category, type Listing } from "@/lib/listings";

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

// "All" first, then each category.
const CATEGORY_ITEMS: (string | null)[] = [null, ...CATEGORIES];

const GRID = "grid grid-cols-2 gap-x-2 gap-y-8 md:grid-cols-3 md:gap-x-3 md:gap-y-10";

type Props = {
  q: string;
  category: string | null;
  // A main-menu group (e.g. ไอทีและเกม): shows every category in it. A category wins over a group.
  group: string | null;
  // Sort order from the URL, so menu links like "ราคาคุ้ม" can set it.
  sort: string | null;
};

export default function Marketplace({ q, category, group, sort: sortParam }: Props) {
  const router = useRouter();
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

  const groupInfo = !category ? CATEGORY_GROUPS.find((g) => g.name === group) : undefined;
  const inScope = (c: Category) => (category ? c === category : !groupInfo || groupInfo.categories.includes(c));
  const shown = all.filter((l) => inScope(l.category) && (!filters || matches(l, filters)));
  const sort: SortKey = sortParam && sortParam in SORTS ? (sortParam as SortKey) : "newest";
  const sorted = SORTS[sort].apply([...shown]);

  // Builds a home URL that keeps the search and sort, with a new category or group.
  const homeUrl = (next: { cat?: string; group?: string; sort?: SortKey }, hash = "#listings") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (next.cat) params.set("cat", next.cat);
    else if (next.group) params.set("group", next.group);
    const s = next.sort ?? sort;
    if (s !== "newest") params.set("sort", s);
    const query = params.toString();
    return `/${query ? `?${query}` : ""}${hash}`;
  };

  const setSort = (s: SortKey) =>
    router.replace(homeUrl({ cat: category ?? undefined, group: groupInfo?.name, sort: s }, ""), { scroll: false });

  const chips: string[] = [];
  if (filters) {
    if (filters.keywords.length) chips.push(`คำค้น: ${filters.keywords.join(", ")}`);
    if (filters.category) chips.push(`หมวด: ${filters.category}`);
    if (filters.maxPrice != null) chips.push(`งบไม่เกิน ${formatBaht(filters.maxPrice)} บาท`);
    if (filters.minWeightKg != null) chips.push(`น้ำหนัก ${filters.minWeightKg} กก. ขึ้นไป`);
  }

  const allActive = !category && !groupInfo;
  const title = q
    ? `ผลการค้นหา “${q}”`
    : (category ?? groupInfo?.name ?? (sort === "fair" ? "ราคาคุ้ม" : "ใกล้คุณใน [ชื่อมหาวิทยาลัย]"));

  // Where you are when the list is filtered (none on the plain home page).
  const categoryGroup = category ? CATEGORY_GROUPS.find((g) => g.categories.includes(category as Category)) : undefined;
  const crumbs: Crumb[] = q
    ? [{ label: `ค้นหา “${q}”` }]
    : category
      ? [...(categoryGroup ? [{ label: categoryGroup.name, href: homeUrl({ group: categoryGroup.name }) }] : []), { label: category }]
      : groupInfo
        ? [{ label: groupInfo.name }]
        : sort === "fair"
          ? [{ label: "ราคาคุ้ม" }]
          : [];

  // Search results hide the hero, so the list title becomes the page's main heading.
  const Heading = q ? "h1" : "h2";

  return (
    <section aria-labelledby="listings-title" className="flex flex-col gap-6">
      {crumbs.length > 0 && <Breadcrumb items={crumbs} className="-mb-4" />}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <Heading id="listings-title" className="text-2xl leading-snug font-semibold">
            {title}
            {listings && <span className="ml-2 font-normal text-fg-muted">({shown.length})</span>}
          </Heading>
          <p className="text-sm text-fg-muted">ป้ายราคาเทียบกับช่วงราคาตลาด (AI ประมาณการ)</p>
        </div>
        <label className="relative flex items-center gap-1 text-base whitespace-nowrap">
          <span className="text-fg-muted">เรียงตาม</span>
          <select
            className="cursor-pointer appearance-none bg-transparent py-2 pr-6 pl-1 font-medium text-fg"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            {Object.entries(SORTS).map(([key, s]) => (
              <option key={key} value={key}>
                {s.label}
              </option>
            ))}
          </select>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-0">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </label>
      </div>

      {/* Phones and tablets: categories as a scrolling row of pills. */}
      <nav aria-label="หมวดสินค้า" className="lg:hidden">
        <ul className="no-scrollbar bleed-x flex gap-2 overflow-x-auto">
          {CATEGORY_ITEMS.map((c) => {
            const active = c ? c === category : allActive;
            return (
              <li key={c ?? "all"} className="flex-none">
                <Link
                  href={homeUrl({ cat: c ?? undefined })}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-10 items-center rounded-full px-4 text-base ${
                    active ? "bg-inverse text-on-inverse" : "border border-line-strong hover:border-fg"
                  }`}
                >
                  {c ?? "ทั้งหมด"}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex gap-10">
        {/* Desktop: categories in a left sidebar, grouped like the main menu (Nike's product pages).
            It scrolls on its own when taller than the screen. */}
        <nav aria-label="หมวดสินค้า" className="hidden w-[220px] flex-none lg:block">
          <ul className="no-scrollbar sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col overflow-y-auto pb-4">
            <li>
              <Link
                href={homeUrl({})}
                aria-current={allActive ? "page" : undefined}
                className={`block py-1 text-base font-semibold ${allActive ? "underline underline-offset-4" : "hover:text-fg-muted"}`}
              >
                ทั้งหมด
              </Link>
            </li>
            {CATEGORY_GROUPS.map((g) => {
              const groupActive = groupInfo?.name === g.name;
              return (
                <li key={g.name} className="mt-4">
                  <Link
                    href={homeUrl({ group: g.name })}
                    aria-current={groupActive ? "page" : undefined}
                    className={`block py-1 text-base font-semibold ${groupActive ? "underline underline-offset-4" : "hover:text-fg-muted"}`}
                  >
                    {g.name}
                  </Link>
                  <ul>
                    {g.categories.map((c) => {
                      const active = c === category;
                      return (
                        <li key={c}>
                          <Link
                            href={homeUrl({ cat: c })}
                            aria-current={active ? "page" : undefined}
                            className={`block py-1 text-base ${active ? "font-semibold text-fg underline underline-offset-4" : "text-fg-muted hover:text-fg"}`}
                          >
                            {c}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {demo && (
            <p className="bg-surface px-4 py-3 text-sm">โหมดตัวอย่าง: ยังไม่ได้เชื่อมต่อฐานข้อมูล จึงแสดงประกาศตัวอย่าง (ดู SETUP.md)</p>
          )}
          {error && <p className="tone-warn bg-surface px-4 py-3 text-sm">{error}</p>}

          {q && (
            <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
              {loading ? (
                <span className="text-fg-muted">AI กำลังอ่านสิ่งที่คุณอยากได้…</span>
              ) : (
                <>
                  <span className="font-medium">{ai ? "AI เข้าใจว่า:" : "ค้นหาด้วย:"}</span>
                  {chips.map((c) => (
                    <span key={c} className="rounded-full bg-surface px-3 py-1">
                      {c}
                    </span>
                  ))}
                </>
              )}
            </div>
          )}

          {loading && !shown.length ? (
            <div aria-hidden="true" className={GRID}>
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex animate-pulse flex-col gap-2 motion-reduce:animate-none">
                  <div className="aspect-square bg-surface" />
                  <div className="mt-1 h-4 w-3/4 bg-surface" />
                  <div className="h-4 w-1/3 bg-surface" />
                </div>
              ))}
            </div>
          ) : shown.length ? (
            <div className={GRID}>
              {sorted.map((l, i) => (
                <ListingCard key={l.id} listing={l} index={i} />
              ))}
            </div>
          ) : (
            !loading &&
            (all.length ? (
              <div className="flex flex-col items-center gap-4 py-16 text-center">
                <p className="text-lg font-semibold">{q ? `ไม่พบสินค้าที่ตรงกับ “${q}”` : "ยังไม่มีสินค้าในหมวดนี้"}</p>
                <p className="text-fg-muted">ลองเปลี่ยนคำค้น เพิ่มงบ หรือดูสินค้าทั้งหมด</p>
                <Link href="/#listings" className="btn-outline">
                  ดูสินค้าทั้งหมด
                </Link>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 py-16 text-center">
                <p className="text-lg font-semibold">ยังไม่มีประกาศ</p>
                <p className="text-fg-muted">เป็นคนแรกที่ลงขาย ถ่ายรูปเดียว AI ตั้งราคาให้</p>
                <Link href="/sell" className="btn-solid">
                  ลงขายชิ้นแรก
                </Link>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
