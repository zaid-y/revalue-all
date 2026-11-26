"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsAdmin, useUser } from "@/lib/data";
import { CATEGORY_GROUPS, categoryExamples, type Category } from "@/lib/listings";
import { setReduce3D, useReduce3D } from "@/lib/prefs";
import { useVoiceInput } from "@/lib/useVoiceInput";
import AccountButton from "./AccountButton";
import { NotifyDot } from "./CommunityParts";
import { useNotifications, useVerified } from "@/lib/community";
import { HERO_AI_EVENT } from "./VoiceAssistant";

// Popular searches shown under the big search box: the first example of each category.
const SUGGESTIONS = CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => categoryExamples(c)[0])).filter(Boolean).slice(0, 8);

// The header shows a compact search pill; clicking it opens a big search box centred under the
// menu (styled like the home hero's box), with popular searches. Escape or a click outside closes it.
function SearchForm() {
  const router = useRouter();
  const params = useSearchParams();
  const urlQ = params.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // Follow the address bar: going home or picking a category clears an old search from the box.
  const [shownFor, setShownFor] = useState(urlQ);
  if (shownFor !== urlQ) {
    setShownFor(urlQ);
    setQ(urlQ);
  }

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  const go = (text: string) => {
    const query = text.trim();
    setQ(query);
    close(false);
    router.push(query ? `/?q=${encodeURIComponent(query)}` : "/");
  };

  const voice = useVoiceInput((text) => {
    setQ(text);
    go(text);
  });

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-tour="search"
        aria-expanded={open}
        aria-controls="search-panel"
        onClick={() => setOpen(true)}
        className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface pr-4 pl-3 text-left transition-colors hover:bg-surface-strong"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="flex-none">
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-5-5" />
        </svg>
        <span className={`min-w-0 flex-1 truncate text-base ${q ? "text-fg" : "text-fg-muted"}`}>{q || "ค้นหาของมือสอง"}</span>
      </button>

      {open && (
        <>
          {/* Dims the page under the header; a click on it closes the search. */}
          {createPortal(<div aria-hidden="true" onClick={() => close()} className="fixed inset-0 z-20 bg-black/40" />, document.body)}
          <div id="search-panel" className="absolute inset-x-0 top-full z-30 border-b border-line bg-[var(--header-bg)] px-4 pt-6 pb-8 shadow-[0_16px_32px_rgba(0,0,0,0.12)]">
            <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
              <div className="hero-chat w-full shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
                <form
                  role="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    go(q);
                  }}
                  className="hero-chat-inner flex h-16 items-center gap-1 pr-2 pl-2"
                >
                  <button type="submit" aria-label="ค้นหา" className="flex h-12 w-12 flex-none items-center justify-center rounded-full hover:bg-surface">
                    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M21 21l-5-5" />
                    </svg>
                  </button>
                  <label htmlFor="q" className="sr-only">
                    ค้นหาสินค้ามือสอง
                  </label>
                  <input
                    ref={input}
                    id="q"
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    enterKeyHint="search"
                    placeholder={voice.listening ? "กำลังฟัง… พูดได้เลย" : "ค้นหาของมือสอง เช่น หูฟังไร้สาย งบไม่เกิน 1,000"}
                    className="h-12 min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-muted focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
                  />
                  <button
                    type="button"
                    onClick={voice.toggle}
                    aria-label={voice.listening ? "หยุดฟัง" : "ค้นหาด้วยเสียง"}
                    aria-pressed={voice.listening}
                    className={`flex h-12 w-12 flex-none items-center justify-center rounded-full bg-inverse text-on-inverse transition-transform motion-safe:hover:scale-105 ${
                      voice.listening ? "ring-[3px] ring-accent motion-safe:animate-pulse" : ""
                    }`}
                  >
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="9" y="3" width="6" height="11" rx="3" />
                      <path d="M5 11a7 7 0 0 0 14 0" />
                      <path d="M12 18v3" />
                    </svg>
                  </button>
                </form>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold text-fg-muted">คำค้นยอดนิยม</p>
                <ul className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <li key={s}>
                      <button type="button" onClick={() => go(s)} className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-page px-4 text-sm hover:border-fg">
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <button type="button" onClick={() => close()} className="self-center text-sm font-medium underline underline-offset-4">
                ปิด
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

// Motion on/off for the whole site (same setting as Settings → reduce 3D effects and motion).
// From tablet width: on phones it would push the header icons onto a second line, so phones use Settings.
function MotionToggle() {
  const off = useReduce3D();
  const label = off ? "เปิดการเคลื่อนไหว" : "ปิดการเคลื่อนไหว";
  return (
    <button type="button" onClick={() => setReduce3D(!off)} aria-pressed={off} aria-label={label} title={label} className="hidden h-11 w-11 items-center justify-center rounded-full hover:bg-surface md:flex">
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 7v10M12 4v16M18 8v8" />
        {off && <path d="M4 4l16 16" />}
      </svg>
    </button>
  );
}

function IconLink({ href, label, dot, children }: { href: string; label: string; dot?: string; children: ReactNode }) {
  return (
    // Hidden from 1024 to 1279px, where the main menu needs the room (chat is also in the account menu).
    <Link href={href} aria-label={dot ? `${label} · ${dot}` : label} title={label} className="relative hidden h-11 w-11 items-center justify-center rounded-full hover:bg-surface md:flex lg:hidden xl:flex">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
      {dot && <NotifyDot label={dot} className="top-2 right-2" />}
    </Link>
  );
}

// Wider padding only from 1440px: below that the centred menu would run into the search box.
const NAV_LINK = "flex items-center px-2 text-base font-medium whitespace-nowrap decoration-2 underline-offset-[10px] hover:underline min-[1440px]:px-4";

// The main menu opens its own page for each group, category and example item.
const categoryHref = (c: Category) => `/browse?cat=${encodeURIComponent(c)}`;
const groupHref = (g: string) => `/browse?group=${encodeURIComponent(g)}`;

// Centred under its tab, but nudged sideways if that would push the card past a screen edge (16px margin).
function keepOnScreen(el: HTMLDivElement | null) {
  if (!el) return;
  el.style.marginLeft = "0px";
  const r = el.getBoundingClientRect();
  const right = document.documentElement.clientWidth - 16;
  const shift = r.left < 16 ? 16 - r.left : r.right > right ? right - r.right : 0;
  el.style.marginLeft = `${shift}px`;
}

// Nike-style main menu. Clicking a group opens its own page (/browse?group=…); pointing at it
// with a mouse opens its panel: one column per category, with example items that run a search.
// Keyboard and touch users open the panel with the small arrow button next to each group.
// The panels are positioned against the full-width main bar, so they span the whole screen.
function MainNav() {
  const [open, setOpen] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(null);
      // Back to the group link, so keyboard users don't lose their place.
      nav.current?.querySelector<HTMLElement>(`[data-group="${open}"]`)?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!nav.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <nav
      ref={nav}
      aria-label="เมนูหลัก"
      onBlur={(e) => {
        if (!nav.current?.contains(e.relatedTarget as Node | null)) setOpen(null);
      }}
      // 50vw, not 50%: on Windows the scrollbar takes ~15px, so 50% of the bar sits left of the window's centre.
      className="hidden flex-1 justify-center self-stretch lg:flex xl:absolute xl:inset-y-0 xl:left-[50vw] xl:flex-none xl:-translate-x-1/2"
    >
      {CATEGORY_GROUPS.map((g) => {
        // A dropdown card centred under its own tab: one column per category (up to 3).
        const cols = Math.min(3, g.categories.length);
        return (
          <div
            key={g.name}
            className="relative flex"
            onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(g.name)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setOpen((o) => (o === g.name ? null : o))}
          >
            <Link
              href={groupHref(g.name)}
              onClick={() => setOpen(null)}
              className={`${NAV_LINK} ${open === g.name ? "underline decoration-accent decoration-[3px]" : ""}`}
            >
              {g.name}
            </Link>
            <button
              type="button"
              data-group={g.name}
              aria-expanded={open === g.name}
              aria-label={`เปิดหมวดย่อยของ${g.name}`}
              onClick={() => setOpen(open === g.name ? null : g.name)}
              className="-ml-2 flex w-7 items-center justify-center self-stretch text-fg-muted hover:text-fg min-[1440px]:-ml-3"
            >
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${open === g.name ? "rotate-180" : ""}`}>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {open === g.name && (
              <div
                ref={keepOnScreen}
                className="absolute top-full left-1/2 z-30 -translate-x-1/2 rounded-b-2xl border border-t-0 border-line border-b-[3px] border-b-accent bg-page p-6 shadow-[0_16px_32px_rgba(0,0,0,0.12)]"
                style={{ width: `min(${cols * 216 + 48}px, calc(100vw - 32px))` }}
              >
                <div className="gap-8" style={{ columnCount: cols }}>
                  {g.categories.map((c) => (
                    <div key={c} className="mb-6 break-inside-avoid">
                      <Link href={categoryHref(c)} onClick={() => setOpen(null)} className="font-semibold text-fg hover:underline">
                        {c}
                      </Link>
                      <ul className="mt-2 flex flex-col">
                        {categoryExamples(c).map((ex) => (
                          <li key={ex}>
                            <Link
                              href={`/browse?q=${encodeURIComponent(ex)}`}
                              onClick={() => setOpen(null)}
                              className="inline-flex min-h-8 items-center text-sm text-fg-muted hover:text-fg"
                            >
                              {ex}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <Link
                  href={groupHref(g.name)}
                  onClick={() => setOpen(null)}
                  className="flex min-h-11 items-center gap-2 border-t border-line pt-4 text-sm font-semibold hover:underline"
                >
                  ดูทั้งหมดใน{g.name}
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

const MENU_ROW = "flex min-h-14 w-full items-center justify-between text-2xl font-medium";
const MENU_SUBROW = "flex min-h-12 items-center text-lg hover:underline";

// Phones and tablets (below 1024px): a full-screen menu like Nike's, with every group and category.
// Rendered into <body> so it covers the bottom tab bar too. Escape or ✕ closes it; Tab stays inside.
function MobileMenu() {
  const isAdmin = useIsAdmin();
  const { user } = useUser();
  const { verified, ready: verifyReady } = useVerified(user?.id);
  // Same rule as the account menu: seller pages only once verified.
  const seller = Boolean(user) && verifyReady && (verified || isAdmin);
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
                          <Link href={groupHref(g.name)} onClick={close} className={`${MENU_SUBROW} font-semibold`}>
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
              </ul>
              <ul className="mt-4 flex flex-col border-t border-line pt-4">
                {[
                  ["/sell", "ลงขาย"],
                  ["/chat", "แชต"],
                  ["/orders", "คำสั่งซื้อ"],
                  ...(seller ? [["/seller", "ร้านของฉัน"]] : []),
                  ...(seller || !verifyReady ? [] : [["/seller/verify", "ยืนยันตัวตนผู้ขาย"]]),
                  ["/wallet", "กระเป๋าคอยน์"],
                  ["/saved", "ที่บันทึกไว้"],
                  ...(seller ? [["/my-listings", "ประกาศของฉัน"]] : []),
                  ["/settings", "ตั้งค่า"],
                  ...(isAdmin ? [["/admin", "ผู้ดูแลระบบ"]] : []),
                  ["/about", "เกี่ยวกับเว็บนี้"],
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

// The home hero has its own search box ("ถาม ReValue AI"), so the header's is hidden while the hero
// is on screen and fades in once it scrolls away, the same way the AI button appears at the bottom.
// Its space is kept, so the sticky header never changes height (which would move the page and make
// the hero flicker in and out of view). Phones have no room for that space, so on the home page
// they keep the hero box and the AI button.
function HeaderSearch() {
  const pathname = usePathname();
  const params = useSearchParams();
  const onHome = pathname === "/" && !params.get("q"); // search results have no hero
  const [heroAi, setHeroAi] = useState<boolean | null>(null); // null: the hero hasn't reported yet
  useEffect(() => {
    const hero = (e: Event) => setHeroAi(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(HERO_AI_EVENT, hero);
    return () => window.removeEventListener(HERO_AI_EVENT, hero);
  }, []);

  if (!onHome) return <SearchForm />;
  const show = heroAi === false;
  return (
    <div
      inert={!show}
      className={`hidden min-w-0 flex-1 transition-opacity duration-200 motion-reduce:transition-none md:flex ${show ? "opacity-100" : "invisible opacity-0"}`}
    >
      <SearchForm />
    </div>
  );
}

// "About this site" beside the logo, except on the home page, whose hero has its own button.
// Hidden at 1024-1279px, where the category menu needs the room (the footer still links to it).
function AboutLink() {
  if (usePathname() === "/") return null;
  return (
    <Link href="/about" className="btn-outline hidden min-h-10 flex-none px-4 text-sm font-semibold md:inline-flex lg:hidden xl:inline-flex xl:min-h-12 xl:px-6 xl:text-base">
      เกี่ยวกับเว็บนี้
    </Link>
  );
}

export default function Header() {
  const notes = useNotifications();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    // Stays at the top of the screen while the page scrolls (like Nike), with a hairline once scrolled.
    <header className={`sticky top-0 z-30 border-b [view-transition-name:site-header] bg-[var(--header-bg)] text-fg transition-colors ${scrolled ? "border-line" : "border-transparent"}`}>
      {/* Main bar. On phones the search drops to its own row; sell/orders move to the bottom bar.
          The outer div is the anchor for the full-width menu panels. */}
      <div className="relative">
        {/* From 1280px the bar spans the whole window, so the search and icons sit at the screen's right edge. */}
        <div className="page-width relative flex flex-wrap items-center gap-x-4 gap-y-2 py-2 md:h-16 md:flex-nowrap md:py-0 xl:max-w-none">
          <Link href="/" className="flex min-h-11 flex-none items-center gap-2" aria-label="ReValue หน้าแรก">
            {/* The mark is a mask filled with the text colour: dark on the light theme, light at night. */}
            <span
              aria-hidden="true"
              className="block h-9 w-9 bg-fg"
              style={{ mask: "url(/logo-mark.png) center / contain no-repeat", WebkitMask: "url(/logo-mark.png) center / contain no-repeat" }}
            />
            <span className="font-display text-2xl font-extrabold tracking-[-0.02em]">ReValue</span>
          </Link>
          <Suspense fallback={null}>
            <AboutLink />
          </Suspense>

          <MainNav />

          <div className="order-last flex min-w-0 basis-full md:order-none md:ml-auto md:w-[clamp(200px,22vw,280px)] md:basis-auto lg:ml-0 lg:w-[190px] xl:ml-auto xl:w-[clamp(168px,13vw,200px)]">
            <Suspense fallback={<div className="h-11 flex-1 rounded-full bg-surface" />}>
              <HeaderSearch />
            </Suspense>
          </div>

          <div className="ml-auto flex flex-none items-center gap-1 md:ml-0">
            {/* The one main action; phones have it as the + in the bottom bar. */}
            <Link href="/sell" data-tour="sell" className="btn-solid mr-1 hidden min-h-10 px-4 text-sm md:inline-flex">
              ลงขาย
            </Link>
            <MotionToggle />
            <IconLink href="/chat" label="แชต" dot={notes.chat ? "มีข้อความใหม่" : undefined}>
              <path d="M4 5h16v11H9l-5 4z" />
            </IconLink>
            <div className="ml-1">
              <AccountButton />
            </div>
            <MobileMenu />
          </div>
        </div>
      </div>

    </header>
  );
}
