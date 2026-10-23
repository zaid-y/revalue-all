"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { CATEGORY_INFO } from "@/lib/listings";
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
    <Link href={href} aria-label={label} title={label} className="hidden h-11 w-11 items-center justify-center rounded-full hover:bg-surface md:flex">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </Link>
  );
}

// Nike-style mega menu: opens on mouse hover or on click/keyboard, shows every category.
// The panel is positioned against the full-width main bar, so it spans the whole screen.
function CategoryMenu() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // Hover only for a real mouse; on touch screens a tap uses the click toggle.
  const onEnter = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const onLeave = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse") return;
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };

  return (
    <div ref={wrap} onPointerEnter={onEnter} onPointerLeave={onLeave} className="flex items-stretch">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="category-menu"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1 px-3 text-[15px] font-medium decoration-2 underline-offset-[10px] hover:underline ${open ? "underline" : ""}`}
      >
        หมวดหมู่
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id="category-menu" className="absolute inset-x-0 top-full z-30 border-t border-line bg-page shadow-[0_16px_32px_rgba(0,0,0,0.08)]">
          <ul className="page-width grid grid-cols-3 gap-x-8 gap-y-6 py-8 xl:grid-cols-5">
            {CATEGORY_INFO.map((c) => (
              <li key={c.name}>
                <Link href={`/?cat=${encodeURIComponent(c.name)}#listings`} onClick={() => setOpen(false)} className="group block">
                  <span className="font-semibold group-hover:underline">{c.name}</span>
                  <span className="block text-sm text-fg-muted">{c.examples.join(", ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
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
          The outer div is the anchor for the full-width category menu. */}
      <div className="relative">
        <div className="page-width flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 md:h-[60px] md:flex-nowrap md:py-0">
          <Link href="/" className="flex min-h-11 flex-none items-center gap-2" aria-label="ReValue หน้าแรก">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="15" className="fill-fg" />
              <path d="M10 17 l4 4 l8 -10" fill="none" className="stroke-page" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-display text-[22px] font-extrabold tracking-[-0.02em]">ReValue</span>
          </Link>

          <nav aria-label="เมนูหลัก" className="hidden flex-1 justify-center self-stretch lg:flex">
            <Link href="/#listings" className="flex items-center px-3 text-[15px] font-medium decoration-2 underline-offset-[10px] hover:underline">
              มาใหม่
            </Link>
            <CategoryMenu />
            <Link href="/sell" className="flex items-center px-3 text-[15px] font-medium decoration-2 underline-offset-[10px] hover:underline">
              ลงขาย
            </Link>
          </nav>

          <div className="order-last flex min-w-0 basis-full md:order-none md:ml-auto md:w-[clamp(200px,22vw,280px)] md:basis-auto lg:ml-0">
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

      {/* Trust strip, like Nike's promo bar */}
      <div className="bg-surface">
        <p className="page-width py-2.5 text-center text-[13px] md:text-sm">
          จ่ายในระบบเท่านั้น เงินถูกกักไว้จนคุณได้ของ{" "}
          <Link href="/terms" className="font-medium underline underline-offset-2">
            อ่านเพิ่มเติม
          </Link>
        </p>
      </div>
    </header>
  );
}
