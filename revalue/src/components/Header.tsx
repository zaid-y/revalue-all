"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { CATEGORY_GROUPS, categoryExamples, type Category } from "@/lib/listings";
import { useMotionPrefs } from "@/lib/useMotionPrefs";
import { useVoiceInput } from "@/lib/useVoiceInput";
import AccountButton from "./AccountButton";

function SearchForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  const go = (text: string) => {
    const query = text.trim();
    router.push(query ? `/?q=${encodeURIComponent(query)}` : "/");
  };

  const voice = useVoiceInput((text) => {
    setQ(text);
    go(text);
  });

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(q);
      }}
      className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-full bg-surface pr-1 pl-1 transition-colors focus-within:bg-surface-strong hover:bg-surface-strong"
    >
      <label htmlFor="q" className="sr-only">
        ค้นหาสินค้ามือสอง
      </label>
      <button type="submit" aria-label="ค้นหา" className="flex h-9 w-9 flex-none items-center justify-center rounded-full">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-5-5" />
        </svg>
      </button>
      <input
        id="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={voice.listening ? "กำลังฟัง… พูดได้เลย" : "ค้นหาของมือสอง"}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-muted"
      />
      <button
        type="button"
        onClick={voice.toggle}
        aria-label={voice.listening ? "หยุดฟัง" : "ค้นหาด้วยเสียง"}
        aria-pressed={voice.listening}
        className={`flex h-9 w-9 flex-none items-center justify-center rounded-full transition-colors ${
          voice.listening ? "animate-pulse bg-inverse text-on-inverse" : "hover:bg-page"
        }`}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0" />
          <path d="M12 18v3" />
        </svg>
      </button>
    </form>
  );
}

function IconLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    // Hidden from 1024 to 1279px, where the main menu needs the room (both pages are also in the top bar / account menu).
    <Link href={href} aria-label={label} title={label} className="hidden h-11 w-11 items-center justify-center rounded-full hover:bg-surface md:flex lg:hidden xl:flex">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </Link>
  );
}

const NAV_LINK = "flex items-center px-2.5 text-[15px] font-medium whitespace-nowrap decoration-2 underline-offset-[10px] hover:underline xl:px-3";

const categoryHref = (c: Category) => `/?cat=${encodeURIComponent(c)}#listings`;

// Nike-style main menu. Each group opens a full-width panel on mouse hover or keyboard focus:
// one column per category, with example items that run a search.
// The panels are positioned against the full-width main bar, so they span the whole screen.
function MainNav() {
  const [open, setOpen] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = (name: string | null) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(name);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(null);
      // Back to the group link, so keyboard users don't lose their place.
      nav.current?.querySelector<HTMLElement>(`[data-group="${open}"]`)?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Hover only for a real mouse; on touch screens the group link just opens the group page.
  const hover = (e: ReactPointerEvent, name: string | null) => {
    if (e.pointerType === "mouse") show(name);
  };

  return (
    <nav
      ref={nav}
      aria-label="เมนูหลัก"
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") closeTimer.current = setTimeout(() => setOpen(null), 150);
      }}
      onBlur={(e) => {
        if (!nav.current?.contains(e.relatedTarget as Node | null)) setOpen(null);
      }}
      className="hidden flex-1 justify-center self-stretch lg:flex"
    >
      <Link href="/#listings" onPointerEnter={(e) => hover(e, null)} onFocus={() => show(null)} className={NAV_LINK}>
        มาใหม่
      </Link>

      {CATEGORY_GROUPS.map((g) => (
        <div key={g.name} className="flex" onPointerEnter={(e) => hover(e, g.name)} onFocus={() => show(g.name)}>
          <Link
            href={`/?group=${encodeURIComponent(g.name)}#listings`}
            data-group={g.name}
            onClick={() => setOpen(null)}
            className={`${NAV_LINK} ${open === g.name ? "underline" : ""}`}
          >
            {g.name}
          </Link>
          {open === g.name && (
            <div className="absolute inset-x-0 top-full z-30 border-t border-line bg-page shadow-[0_16px_32px_rgba(0,0,0,0.08)]">
              <div className="page-width flex flex-wrap justify-center gap-x-14 gap-y-8 pt-8 pb-10">
                {g.categories.map((c) => (
                  <div key={c} className="min-w-[150px]">
                    <Link href={categoryHref(c)} onClick={() => setOpen(null)} className="font-semibold hover:underline">
                      {c}
                    </Link>
                    <ul className="mt-3 flex flex-col gap-2">
                      {categoryExamples(c).map((ex) => (
                        <li key={ex}>
                          <Link
                            href={`/?q=${encodeURIComponent(ex)}#listings`}
                            onClick={() => setOpen(null)}
                            className="text-[15px] text-fg-muted hover:text-fg"
                          >
                            {ex}
                          </Link>
                        </li>
                      ))}
                      <li>
                        <Link href={categoryHref(c)} onClick={() => setOpen(null)} className="text-[15px] text-fg-muted underline underline-offset-2 hover:text-fg">
                          ดูทั้งหมด
                        </Link>
                      </li>
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}

      <Link href="/?sort=fair#listings" onPointerEnter={(e) => hover(e, null)} onFocus={() => show(null)} className={NAV_LINK}>
        ราคาคุ้ม
      </Link>
    </nav>
  );
}

// Rotating messages under the main bar, like Nike's promo strip.
const PROMOS: { text: string; links: { href: string; label: string }[] }[] = [
  {
    text: "ถ่ายรูปเดียว AI ตั้งราคาและเขียนประกาศให้",
    links: [
      { href: "/sell", label: "ลงขายเลย" },
      { href: "/#how-it-works", label: "ดูวิธีขาย" },
    ],
  },
  {
    text: "จ่ายในระบบเท่านั้น เงินถูกกักไว้จนคุณได้ของ",
    links: [{ href: "/terms", label: "อ่านข้อตกลงและการคืนเงิน" }],
  },
  {
    text: "ทุกประกาศมีป้ายเทียบราคาตลาด รู้ทันทีว่าแพงหรือถูกผิดปกติ",
    links: [{ href: "/?sort=fair#listings", label: "ดูของราคาคุ้ม" }],
  },
];

function PromoStrip() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const { reduceMotion } = useMotionPrefs();
  const auto = !paused && !reduceMotion;

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setI((n) => (n + 1) % PROMOS.length), 5000);
    return () => clearInterval(t);
  }, [auto]);

  const step = (d: number) => setI((n) => (n + d + PROMOS.length) % PROMOS.length);
  const promo = PROMOS[i];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="ข่าวสารจาก ReValue"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="bg-surface"
    >
      <div className="page-width flex min-h-[64px] items-center gap-2 py-2.5">
        <button type="button" onClick={() => step(-1)} aria-label="ข้อความก่อนหน้า" className="hidden h-9 w-9 flex-none items-center justify-center rounded-full hover:bg-surface-strong md:flex">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        {/* Announced only when the visitor moves it; silent while it rotates by itself. */}
        <div key={i} aria-live={auto ? "off" : "polite"} className="flex-1 text-center motion-safe:animate-[promo-in_0.4s_ease-out]">
          <p className="text-[14px] md:text-[15px]">{promo.text}</p>
          <p className="flex justify-center gap-3 text-xs font-semibold">
            {promo.links.map((l) => (
              <Link key={l.href} href={l.href} className="underline underline-offset-2 hover:text-fg-muted">
                {l.label}
              </Link>
            ))}
          </p>
        </div>
        <button type="button" onClick={() => step(1)} aria-label="ข้อความถัดไป" className="hidden h-9 w-9 flex-none items-center justify-center rounded-full hover:bg-surface-strong md:flex">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>
    </section>
  );
}

function Divider() {
  return <span aria-hidden="true" className="h-3 w-px bg-fg/40" />;
}

export default function Header() {
  return (
    <header className="relative z-20 bg-[var(--header-bg)] text-fg">
      {/* Small links bar */}
      <div className="hidden bg-surface md:block">
        <div className="page-width flex h-9 items-center justify-end gap-3 text-xs font-medium">
          <Link href="/sell" className="hover:text-fg-muted">
            ลงขาย
          </Link>
          <Divider />
          <Link href="/orders" className="hover:text-fg-muted">
            คำสั่งซื้อ
          </Link>
          <Divider />
          <Link href="/terms" className="hover:text-fg-muted">
            ข้อตกลงและการคืนเงิน
          </Link>
        </div>
      </div>

      {/* Main bar. On phones the search drops to its own row; sell/orders move to the bottom bar.
          The outer div is the anchor for the full-width menu panels. */}
      <div className="relative">
        <div className="page-width flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 md:h-[60px] md:flex-nowrap md:py-0">
          <Link href="/" className="flex min-h-11 flex-none items-center gap-2" aria-label="ReValue หน้าแรก">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="15" className="fill-fg" />
              <path d="M10 17 l4 4 l8 -10" fill="none" className="stroke-page" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-display text-[22px] font-extrabold tracking-[-0.02em]">ReValue</span>
          </Link>

          <MainNav />

          <div className="order-last flex min-w-0 basis-full md:order-none md:ml-auto md:w-[clamp(200px,22vw,280px)] md:basis-auto lg:ml-0 lg:w-[190px] xl:w-[clamp(200px,16vw,260px)]">
            <Suspense fallback={<div className="h-11 flex-1 rounded-full bg-surface" />}>
              <SearchForm />
            </Suspense>
          </div>

          <div className="ml-auto flex flex-none items-center gap-1 md:ml-0">
            <IconLink href="/saved" label="ที่บันทึกไว้">
              <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" />
            </IconLink>
            <IconLink href="/orders" label="คำสั่งซื้อ">
              <path d="M5 8h14l-1 12H6z" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" />
            </IconLink>
            <div className="ml-1">
              <AccountButton />
            </div>
          </div>
        </div>
      </div>

      <PromoStrip />
    </header>
  );
}
