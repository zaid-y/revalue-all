"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsAdmin } from "@/lib/data";
import { CATEGORY_GROUPS, categoryExamples, type Category } from "@/lib/listings";
import { useMotionPrefs } from "@/lib/useMotionPrefs";
import { useVoiceInput } from "@/lib/useVoiceInput";
import AccountButton from "./AccountButton";
import ThemeToggle from "./ThemeToggle";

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
        className="min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-muted"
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

const NAV_LINK = "flex items-center px-2 text-base font-medium whitespace-nowrap decoration-2 underline-offset-[10px] hover:underline xl:px-4";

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
              <div className="page-width flex flex-wrap justify-center gap-x-16 gap-y-8 pt-8 pb-12">
                {g.categories.map((c) => (
                  <div key={c} className="min-w-[150px]">
                    <Link href={categoryHref(c)} onClick={() => setOpen(null)} className="font-semibold hover:underline">
                      {c}
                    </Link>
                    <ul className="mt-4 flex flex-col gap-2">
                      {categoryExamples(c).map((ex) => (
                        <li key={ex}>
                          <Link
                            href={`/?q=${encodeURIComponent(ex)}#listings`}
                            onClick={() => setOpen(null)}
                            className="text-base text-fg-muted hover:text-fg"
                          >
                            {ex}
                          </Link>
                        </li>
                      ))}
                      <li>
                        <Link href={categoryHref(c)} onClick={() => setOpen(null)} className="text-base text-fg-muted underline underline-offset-2 hover:text-fg">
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
      <div className="page-width flex min-h-16 items-center gap-2 py-2">
        <button type="button" onClick={() => step(-1)} aria-label="ข้อความก่อนหน้า" className="hidden h-9 w-9 flex-none items-center justify-center rounded-full hover:bg-surface-strong md:flex">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        {/* Announced only when the visitor moves it; silent while it rotates by itself. */}
        <div key={i} aria-live={auto ? "off" : "polite"} className="flex-1 text-center motion-safe:animate-[promo-in_0.4s_ease-out]">
          <p className="text-sm md:text-base">{promo.text}</p>
          <p className="flex justify-center gap-4 text-xs font-semibold">
            {promo.links.map((l) => (
              <Link key={l.href} href={l.href} className="inline-flex min-h-6 items-center underline underline-offset-2 hover:text-fg-muted">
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

const MENU_ROW = "flex min-h-14 w-full items-center justify-between text-2xl font-medium";
const MENU_SUBROW = "flex min-h-12 items-center text-lg hover:underline";

// Phones and tablets (below 1024px): a full-screen menu like Nike's, with every group and category.
// Rendered into <body> so it covers the bottom tab bar too. Escape or ✕ closes it; Tab stays inside.
function MobileMenu() {
  const isAdmin = useIsAdmin();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const button = openButton.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>("a, button, summary")];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={openButton}
        type="button"
        aria-label="เปิดเมนู"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen(true)}
        className="flex h-11 w-11 flex-none items-center justify-center rounded-full hover:bg-surface lg:hidden"
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div ref={panel} id="mobile-menu" role="dialog" aria-modal="true" aria-label="เมนู" className="fixed inset-0 z-50 flex flex-col bg-page text-fg lg:hidden">
            <div className="page-width flex h-16 flex-none items-center justify-between border-b border-line">
              <span className="type-h3">เมนู</span>
              <button type="button" aria-label="ปิดเมนู" onClick={close} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface">
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <nav aria-label="เมนูหลัก" className="page-width flex-1 overflow-y-auto py-4">
              <ul className="flex flex-col">
                <li>
                  <Link href="/#listings" onClick={close} className={MENU_ROW}>
                    มาใหม่
                  </Link>
                </li>
                {CATEGORY_GROUPS.map((g) => (
                  <li key={g.name}>
                    <details className="group">
                      <summary className={`${MENU_ROW} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                        {g.name}
                        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180">
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </summary>
                      <ul className="flex flex-col pb-4 pl-4">
                        <li>
                          <Link href={`/?group=${encodeURIComponent(g.name)}#listings`} onClick={close} className={`${MENU_SUBROW} font-semibold`}>
                            ทั้งหมดใน{g.name}
                          </Link>
                        </li>
                        {g.categories.map((c) => (
                          <li key={c}>
                            <Link href={categoryHref(c)} onClick={close} className={MENU_SUBROW}>
                              {c}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ))}
                <li>
                  <Link href="/?sort=fair#listings" onClick={close} className={MENU_ROW}>
                    ราคาคุ้ม
                  </Link>
                </li>
              </ul>
              <ul className="mt-4 flex flex-col border-t border-line pt-4">
                {[
                  ["/sell", "ลงขาย"],
                  ["/chat", "แชต"],
                  ["/orders", "คำสั่งซื้อ"],
                  ["/seller", "ร้านของฉัน"],
                  ["/wallet", "กระเป๋าคอยน์"],
                  ["/saved", "ที่บันทึกไว้"],
                  ["/my-listings", "ประกาศของฉัน"],
                  ["/settings", "ตั้งค่า"],
                  ...(isAdmin ? [["/admin/products", "ผู้ดูแลระบบ"]] : []),
                  ["/terms", "ข้อตกลงและการคืนเงิน"],
                ].map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} onClick={close} className={MENU_SUBROW}>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>,
          document.body,
        )}
    </>
  );
}

export default function Header() {
  return (
    <header className="relative z-20 bg-[var(--header-bg)] text-fg">
      {/* Small links bar */}
      <div className="hidden bg-surface md:block">
        <div className="page-width flex h-9 items-center justify-end gap-2 text-xs font-medium">
          <Link href="/sell" className="inline-flex min-h-6 items-center hover:text-fg-muted">
            ลงขาย
          </Link>
          <Divider />
          <Link href="/seller" className="inline-flex min-h-6 items-center hover:text-fg-muted">
            ร้านของฉัน
          </Link>
          <Divider />
          <Link href="/orders" className="inline-flex min-h-6 items-center hover:text-fg-muted">
            คำสั่งซื้อ
          </Link>
          <Divider />
          <Link href="/wallet" className="inline-flex min-h-6 items-center hover:text-fg-muted">
            กระเป๋าคอยน์
          </Link>
          <Divider />
          <Link href="/terms" className="inline-flex min-h-6 items-center hover:text-fg-muted">
            ข้อตกลงและการคืนเงิน
          </Link>
        </div>
      </div>

      {/* Main bar. On phones the search drops to its own row; sell/orders move to the bottom bar.
          The outer div is the anchor for the full-width menu panels. */}
      <div className="relative">
        <div className="page-width flex flex-wrap items-center gap-x-4 gap-y-2 py-2 md:h-16 md:flex-nowrap md:py-0">
          <Link href="/" className="flex min-h-11 flex-none items-center gap-2" aria-label="ReValue หน้าแรก">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="15" className="fill-fg" />
              <path d="M10 17 l4 4 l8 -10" fill="none" className="stroke-page" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-display text-2xl font-extrabold tracking-[-0.02em]">ReValue</span>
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
            <IconLink href="/chat" label="แชต">
              <path d="M4 5h16v11H9l-5 4z" />
            </IconLink>
            <IconLink href="/orders" label="คำสั่งซื้อ">
              <path d="M5 8h14l-1 12H6z" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" />
            </IconLink>
            <ThemeToggle />
            <div className="ml-1">
              <AccountButton />
            </div>
            <MobileMenu />
          </div>
        </div>
      </div>

      <PromoStrip />
    </header>
  );
}
