"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { threadsFor, unread, type Actor, type Message, type Thread } from "@/lib/community";
import { formatBaht } from "@/lib/listings";
import { Avatar, when } from "@/components/CommunityParts";

type Tab = "all" | "buying" | "selling";
const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "ทั้งหมด" },
  { id: "buying", label: "ซื้อ" },
  { id: "selling", label: "ขาย" },
];

export function preview(m: Message | undefined, me: string) {
  if (!m) return "ยังไม่มีข้อความ";
  const who = m.from === me ? "คุณ: " : "";
  switch (m.kind) {
    case "text":
      return who + m.text;
    case "image":
      return `${who}ส่งรูป`;
    case "shipped":
      return `ผู้ขายยืนยันส่งของแล้ว · ${m.tracking}`;
    case "received":
      return "ผู้ซื้อยืนยันรับของแล้ว";
    case "support":
      return `แจ้งทีมซัพพอร์ต: ${m.text}`;
  }
}

// Left column of the chat: who you're talking to, search, and recent chats.
export default function ChatSidebar({ actor, threads, active }: { actor: Actor; threads: Thread[]; active?: Thread | null }) {
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const searchId = useId();
  const mine = threadsFor(threads, actor.id);
  const query = q.trim().toLowerCase();
  const shown = mine.filter((t) => {
    if (tab !== "all" && (tab === "selling") !== (t.sellerId === actor.id)) return false;
    if (!query) return true;
    const other = t.sellerId === actor.id ? t.buyerName : t.sellerName;
    return other.toLowerCase().includes(query) || t.listingTitle.toLowerCase().includes(query);
  });

  // The profile card: the other person in the open chat, or you when none is open.
  const selling = active ? active.sellerId === actor.id : false;
  const otherName = active ? (selling ? active.buyerName : active.sellerName) : actor.name;

  // w-full + min-w-0: stay inside the grid column instead of growing to fit long names.
  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col gap-4">
      <div className="flex items-center gap-2">
        {active && (
          <Link href="/chat" aria-label="กลับไปรายการแชต" className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-surface lg:hidden">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </Link>
        )}
        <h1 className="type-h2">แชต</h1>
      </div>

      <section aria-label={active ? "โปรไฟล์คู่สนทนา" : "โปรไฟล์ของคุณ"} className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-4 text-center">
        <Avatar name={otherName} size={64} userId={active ? (selling ? active.buyerId : active.sellerId) : actor.id} />
        <b className="font-semibold">{otherName}</b>
        {active ? (
          <>
            <span className="rounded-full bg-page px-3 py-1 text-xs font-semibold">{selling ? "ผู้ซื้อ" : "ร้านค้า · ผู้ขาย"}</span>
            {!selling && (
              <Link href={`/shop/${active.sellerId}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2">
                ดูโปรไฟล์ร้าน
              </Link>
            )}
          </>
        ) : (
          <span className="text-xs text-fg-muted">เลือกแชตเพื่อดูโปรไฟล์คู่สนทนา</span>
        )}
      </section>

      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          ค้นหาแชต
        </label>
        <input id={searchId} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อหรือสินค้า" className="field pr-11" />
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-fg-muted">
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-5-5" />
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg-muted">แชตล่าสุด</h2>
        <div role="group" aria-label="กรองแชต" className="flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-11 rounded-full px-3 text-xs font-semibold ${tab === t.id ? "bg-inverse text-on-inverse" : "text-fg-muted hover:text-fg"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <ul className="-mx-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2">
        {shown.length === 0 && <li className="px-2 py-8 text-center text-sm text-fg-muted">{q ? "ไม่พบแชตที่ค้นหา" : "ยังไม่มีแชต"}</li>}
        {shown.map((t) => {
          const isActive = t.id === active?.id;
          const other = t.sellerId === actor.id ? t.buyerName : t.sellerName;
          const last = t.messages.at(-1);
          const isNew = !isActive && unread(t, actor.id);
          return (
            <li key={t.id}>
              <Link
                href={`/chat/${t.id}`}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-start gap-2 rounded-2xl border-l-4 p-2 ${isActive ? "border-accent bg-surface" : "border-transparent hover:bg-surface"}`}
              >
                <Avatar name={other} size={40} userId={t.sellerId === actor.id ? t.buyerId : t.sellerId} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center justify-between gap-2">
                    <b className="truncate text-sm font-semibold">{other}</b>
                    <span className="flex-none text-xs text-fg-muted">{when(last?.at ?? t.createdAt).split(" ").slice(-1)[0]}</span>
                  </span>
                  <span className="truncate text-xs text-fg-muted">
                    {t.listingTitle} · ฿{formatBaht(t.listingPrice)}
                  </span>
                  <span className={`truncate text-xs ${isNew ? "font-semibold text-fg" : "text-fg-muted"}`}>
                    {isNew && <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full bg-accent" />}
                    {isNew && <span className="sr-only">ข้อความใหม่: </span>}
                    {preview(last, actor.id)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
