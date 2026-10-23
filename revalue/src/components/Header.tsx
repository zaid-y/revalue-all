"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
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
      className="flex min-w-0 flex-1 items-center gap-2 rounded-3xl border border-white/20 bg-white/10 py-1 pr-1 pl-3.5"
    >
      <label htmlFor="q" className="sr-only">
        ค้นหาสินค้ามือสอง
      </label>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#c9d2e0" strokeWidth="2" strokeLinecap="round">
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-5-5" />
      </svg>
      <input
        id="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={voice.listening ? "กำลังฟัง… พูดได้เลย" : "พิมพ์หรือพูดสิ่งที่อยากได้ เช่น เก้าอี้เกมมิ่ง งบ 3,000"}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-muted/80"
      />
      <button
        type="button"
        onClick={voice.toggle}
        aria-label={voice.listening ? "หยุดฟัง" : "ค้นหาด้วยเสียง"}
        aria-pressed={voice.listening}
        className={`flex h-11 w-11 flex-none items-center justify-center rounded-full ${voice.listening ? "animate-pulse bg-white" : "bg-gold"}`}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0b1849" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0" />
          <path d="M12 18v3" />
        </svg>
      </button>
    </form>
  );
}

export default function Header() {
  return (
    <header className="relative z-10 px-[clamp(12px,3vw,32px)] pt-4">
      <div className="glass-strong mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[28px] py-2.5 pr-3 pl-4">
        <Link href="/" className="flex min-h-11 items-center gap-2">
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="14" fill="#e4b028" />
            <path d="M10 17 l4 4 l8 -10" fill="none" stroke="#124d1c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="font-display text-[22px] font-bold text-white">ReValue</span>
        </Link>
        {/* On phones the search drops to its own row; sell/orders move to the bottom bar. */}
        <div className="order-last flex min-w-0 basis-full md:order-none md:flex-[1_1_300px] md:basis-auto">
          <Suspense fallback={<div className="flex-1" />}>
            <SearchForm />
          </Suspense>
        </div>
        <nav aria-label="เมนูหลัก" className="ml-auto flex flex-wrap items-center gap-2 md:ml-0">
          {/* Wrapped: the .btn-* display rule would override `hidden` on the links themselves. */}
          <div className="hidden gap-2 md:flex">
            <Link href="/sell" className="btn-gold">
              + ลงขาย
            </Link>
            <Link href="/orders" className="btn-glass">
              คำสั่งซื้อ
            </Link>
          </div>
          <AccountButton />
        </nav>
      </div>
    </header>
  );
}
