"use client";

import Link from "next/link";
import { useEffect } from "react";
import { markInboxSeen, useActor, useCommunity } from "@/lib/community";
import ChatSidebar from "@/components/ChatSidebar";
import { MockNote } from "@/components/CommunityParts";

// Chat home: recent chats on the left; pick one to open it in the middle.
export default function ChatInbox() {
  const { actor, ready } = useActor();
  const store = useCommunity();

  // Opening the chat page clears the red dot on the chat icon.
  useEffect(() => {
    if (actor && store.ready) markInboxSeen(actor.id, store.threads);
  }, [actor, store.ready, store.threads]);

  if (!ready || !store.ready) return <main className="page-width min-h-[60vh] pt-8" />;
  if (!actor)
    return (
      <main className="page-width flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="type-h1">แชต</h1>
        <p className="text-fg-muted">เข้าสู่ระบบเพื่อดูแชต</p>
        <Link href="/login?next=/chat" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </main>
    );

  return (
    <main className="page-width pt-6 pb-16">
      <div className="grid-12 items-stretch gap-y-6 lg:h-[calc(100vh-11rem)] lg:min-h-[560px]">
        <aside data-tour="chat-list" className="col-span-full flex min-h-[60vh] min-w-0 lg:col-span-3 lg:min-h-0">
          <ChatSidebar actor={actor} threads={store.threads} />
        </aside>

        <section aria-label="ยังไม่ได้เลือกแชต" className="hidden flex-col items-center justify-center gap-4 rounded-3xl border border-line bg-surface p-8 text-center lg:col-span-6 lg:flex">
          <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-full bg-page">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 5h16v11H9l-5 4z" />
            </svg>
          </span>
          <p className="type-h3">เลือกแชตจากรายการทางซ้าย</p>
          <p className="max-w-[360px] text-fg-muted">หรือกด “แชตกับผู้ขาย” ในหน้าสินค้า เพื่อถามก่อนซื้อ</p>
          <Link href="/#listings" className="btn-solid">
            ไปเลือกของ
          </Link>
        </section>

        <aside data-tour="chat-tips" className="hidden min-w-0 flex-col gap-4 lg:col-span-3 lg:flex">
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
