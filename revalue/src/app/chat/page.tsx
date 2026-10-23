"use client";

import Link from "next/link";
import { useState } from "react";
import { threadsFor, unread, useActor, useCommunity, type Message, type Thread } from "@/lib/community";
import { formatBaht } from "@/lib/listings";
import Breadcrumb from "@/components/Breadcrumb";
import { Avatar, MockNote, when } from "@/components/CommunityParts";

type Tab = "all" | "buying" | "selling";
const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "ทั้งหมด" },
  { id: "buying", label: "ฝั่งซื้อ" },
  { id: "selling", label: "ฝั่งขาย" },
];

function preview(m: Message | undefined, me: string) {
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

function Row({ t, me }: { t: Thread; me: string }) {
  const selling = t.sellerId === me;
  const other = selling ? t.buyerName : t.sellerName;
  const last = t.messages.at(-1);
  const isNew = unread(t, me);
  return (
    <li>
      <Link href={`/chat/${t.id}`} className="flex items-start gap-4 rounded-2xl p-4 hover:bg-surface">
        <Avatar name={other} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-x-2">
            <b className="font-semibold">{other}</b>
            <span className="rounded-full bg-surface px-2 text-xs font-semibold">{selling ? "คุณขาย" : "คุณซื้อ"}</span>
            {t.sample && <span className="text-xs text-fg-muted">ตัวอย่าง</span>}
          </span>
          <span className="truncate text-sm text-fg-muted">
            {t.listingTitle} · ฿{formatBaht(t.listingPrice)}
          </span>
          <span className={`truncate text-sm ${isNew ? "font-semibold text-fg" : "text-fg-muted"}`}>{preview(last, me)}</span>
        </span>
        <span className="flex flex-none flex-col items-end gap-2 text-xs text-fg-muted">
          {when(last?.at ?? t.createdAt)}
          {isNew && (
            <span className="flex items-center gap-1 font-semibold text-accent">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" />
              ข้อความใหม่
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

export default function ChatInbox() {
  const { actor, ready } = useActor();
  const store = useCommunity();
  const [tab, setTab] = useState<Tab>("all");

  let body: React.ReactNode;
  if (!ready || !store.ready) body = <div className="min-h-40" />;
  else if (!actor)
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบเพื่อดูแชต</p>
        <Link href="/login?next=/chat" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  else {
    const mine = threadsFor(store.threads, actor.id);
    const count = (t: Tab) => mine.filter((x) => t === "all" || (t === "selling") === (x.sellerId === actor.id)).length;
    const shown = mine.filter((x) => tab === "all" || (tab === "selling") === (x.sellerId === actor.id));
    body = (
      <>
        <div role="group" aria-label="กรองแชต" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`${tab === t.id ? "btn-solid" : "btn-outline"} min-h-11 px-4 text-sm`}
            >
              {t.label} ({count(t.id)})
            </button>
          ))}
        </div>
        {shown.length ? (
          <ul className="flex flex-col divide-y divide-line">{shown.map((t) => <Row key={t.id} t={t} me={actor.id} />)}</ul>
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
            <p className="type-h3">{tab === "selling" ? "ยังไม่มีใครทักเรื่องของที่คุณขาย" : "ยังไม่มีแชต"}</p>
            <p className="text-fg-muted">กด “แชตกับผู้ขาย” ในหน้าสินค้า เพื่อถามก่อนซื้อ</p>
            <Link href="/#listings" className="btn-solid">
              ไปเลือกของ
            </Link>
          </div>
        )}
      </>
    );
  }

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "แชต" }]} />
        <h1 className="type-h1">แชต</h1>
      </div>
      <div className="grid-12 items-start gap-y-8">
        <div className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-8">{body}</div>
        <aside className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-4">
          <div className="flex flex-col gap-2 rounded-2xl bg-surface p-6 text-sm">
            <h2 className="type-h3">คุยในแชตเท่านั้น</h2>
            <ul className="list-disc space-y-1 pl-6">
              <li>ผู้ขายยืนยันส่งของพร้อมรูปพัสดุในแชต</li>
              <li>ผู้ซื้อกดยืนยันรับของในแชต แล้วเงินถึงผู้ขาย</li>
              <li>มีปัญหา กด “แจ้งทีมซัพพอร์ต” ทีมงานเห็นแชตนี้เป็นหลักฐาน</li>
              <li>อย่าโอนเงินนอกระบบ ระบบคุ้มครองเฉพาะการจ่ายในเว็บ</li>
            </ul>
          </div>
          <MockNote />
        </aside>
      </div>
    </main>
  );
}
