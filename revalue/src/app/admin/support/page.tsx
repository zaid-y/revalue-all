"use client";

import { useId, useState } from "react";
import { resolveTicket, useCommunity, type Thread, type Ticket } from "@/lib/community";
import { useIsAdmin } from "@/lib/data";
import { getSupabase } from "@/lib/supabase/client";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";
import { MockNote, when } from "@/components/CommunityParts";

function Transcript({ thread }: { thread: Thread }) {
  const name = (from: string) => (from === thread.sellerId ? `ผู้ขาย (${thread.sellerName})` : `ผู้ซื้อ (${thread.buyerName})`);
  return (
    <details className="rounded-xl bg-surface p-4">
      <summary className="cursor-pointer font-semibold">ดูแชตทั้งหมด ({thread.messages.length} ข้อความ)</summary>
      <ol className="mt-4 flex flex-col gap-2 text-sm">
        {thread.messages.map((m) => (
          <li key={m.id} className="flex flex-col">
            <span className="text-xs text-fg-muted">
              {name(m.from)} · {when(m.at)}
            </span>
            {m.kind === "text" && <span>{m.text}</span>}
            {m.kind === "image" && <span className="text-fg-muted">[ส่งรูป]</span>}
            {m.kind === "shipped" && (
              <span className="flex flex-col gap-1">
                <b>ยืนยันส่งของ · เลขพัสดุ {m.tracking}</b>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.image && <img src={m.image} alt="รูปพัสดุที่ผู้ขายแนบ" className="max-h-40 w-fit rounded-lg object-cover" />}
              </span>
            )}
            {m.kind === "received" && <b>ยืนยันรับของ</b>}
            {m.kind === "support" && <b>แจ้งซัพพอร์ต: {m.text}</b>}
          </li>
        ))}
      </ol>
    </details>
  );
}

function TicketCard({ t, thread }: { t: Ticket; thread?: Thread }) {
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col">
          <b className="type-h3">{t.topic}</b>
          <span className="text-sm text-fg-muted">
            {t.ref} · {t.role === "buyer" ? "ผู้ซื้อ" : "ผู้ขาย"} {t.fromName} · {t.listingTitle} · {when(t.createdAt)}
            {t.sample && " · ตัวอย่าง"}
          </span>
        </div>
        <span className={`text-sm font-semibold ${t.status === "open" ? "tone-high" : "tone-fair"}`}>{t.status === "open" ? "รอตอบ" : "ปิดเรื่องแล้ว"}</span>
      </div>
      <p className="whitespace-pre-line">{t.detail}</p>
      {t.orderId && <p className="text-sm text-fg-muted">คำสั่งซื้อ #{t.orderId.slice(0, 8).toUpperCase()} · ตัดสินเงินได้ที่หน้าเคสข้อพิพาท</p>}
      {thread ? <Transcript thread={thread} /> : <p className="text-sm text-fg-muted">ไม่มีแชตแนบ</p>}
      {t.status === "resolved" ? (
        <p className="rounded-xl bg-surface p-4 text-sm">
          <b>คำตอบทีมงาน:</b> {t.reply}
        </p>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (reply.trim().length < 5) return setError("เขียนคำตอบให้ผู้ใช้ก่อนปิดเรื่อง");
            try {
              resolveTicket(t.id, reply);
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <label htmlFor={id} className="font-semibold">
            คำตอบถึงผู้ใช้
          </label>
          <textarea id={id} rows={3} className="field py-2" value={reply} onChange={(e) => setReply(e.target.value)} aria-invalid={Boolean(error)} />
          {error && <p className="tone-warn text-sm font-medium">{error}</p>}
          <button type="submit" className="btn-solid self-start">
            ตอบและปิดเรื่อง
          </button>
        </form>
      )}
    </li>
  );
}

export default function AdminSupportPage() {
  const isAdmin = useIsAdmin();
  const { tickets, threads, ready } = useCommunity();
  const [show, setShow] = useState<"open" | "resolved">("open");
  const allowed = isAdmin || !getSupabase();
  const list = tickets.filter((t) => t.status === show).sort((a, b) => (show === "open" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <Breadcrumb items={[{ label: "ผู้ดูแล", href: "/admin" }, { label: "ทีมซัพพอร์ต" }]} />
        <h1 className="type-h1">ทีมซัพพอร์ต</h1>
        <AdminNav current="/admin/support" />
      </div>
      {!allowed ? (
        <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">หน้านี้สำหรับทีมงานเท่านั้น</p>
      ) : (
        <div className="grid-12 items-start gap-y-6">
          <div className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-8">
            <div role="group" aria-label="สถานะ" className="flex flex-wrap gap-2">
              {(["open", "resolved"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)} className={`${show === s ? "btn-solid" : "btn-outline"} min-h-11 px-4 text-sm`}>
                  {s === "open" ? "รอตอบ" : "ปิดแล้ว"} ({tickets.filter((t) => t.status === s).length})
                </button>
              ))}
            </div>
            {!ready ? null : list.length ? (
              <ul className="flex flex-col gap-4">
                {list.map((t) => (
                  <TicketCard key={t.id} t={t} thread={threads.find((x) => x.id === t.threadId)} />
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-line px-6 py-12 text-center type-h3">ไม่มีเรื่อง{show === "open" ? "ที่รอตอบ" : "ที่ปิดแล้ว"}</p>
            )}
          </div>
          <aside className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-4">
            <div className="flex flex-col gap-2 rounded-2xl bg-surface p-6 text-sm">
              <h2 className="type-h3">หลักการตอบ</h2>
              <ul className="list-disc space-y-1 pl-6">
                <li>อ่านแชตทั้งหมดก่อนตอบ ไม่เชื่อฝ่ายเดียว</li>
                <li>เรื่องเงิน ตัดสินที่หน้าเคสข้อพิพาท ไม่ใช่ที่นี่</li>
                <li>ตอบภายใน 24 ชั่วโมง เรียงจากเรื่องเก่าสุด</li>
              </ul>
            </div>
            <MockNote />
          </aside>
        </div>
      )}
    </main>
  );
}
