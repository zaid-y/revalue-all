"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@/lib/data";
import { formatBaht } from "@/lib/listings";
import { getSupabase } from "@/lib/supabase/client";

type Order = {
  id: string;
  buyer_id: string;
  seller_id: string;
  title: string;
  amount: number;
  status: "awaiting_payment" | "held" | "shipped" | "released" | "dispute" | "refunded" | "cancelled";
  tracking_number: string | null;
  dispute_reason: string | null;
  release_after: string | null;
  created_at: string;
};

const STATUS: Record<Order["status"], { label: string; tone: string }> = {
  awaiting_payment: { label: "รอชำระเงิน", tone: "neutral" },
  held: { label: "ชำระแล้ว · เงินถูกกักไว้", tone: "high" },
  shipped: { label: "ส่งของแล้ว · รอผู้ซื้อตรวจ", tone: "high" },
  released: { label: "ปล่อยเงินให้ผู้ขายแล้ว", tone: "fair" },
  dispute: { label: "เปิดเคสแล้ว · เงินยังถูกกักไว้", tone: "warn" },
  refunded: { label: "คืนเงินแล้ว", tone: "neutral" },
  cancelled: { label: "ยกเลิก", tone: "neutral" },
};

const ORDER_OF_STEPS: Order["status"][] = ["awaiting_payment", "held", "shipped", "released"];

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, new Date(until).getTime() - now);
  return (
    <b className="text-[#f3c64a]">
      {Math.floor(left / 3_600_000)}:{String(Math.floor((left % 3_600_000) / 60_000)).padStart(2, "0")} ชม.
    </b>
  );
}

function Step({ done, current, title, children }: { done: boolean; current: boolean; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3 pb-3.5 last:pb-0">
      <span
        aria-hidden="true"
        className={`flex h-7 w-7 flex-none items-center justify-center rounded-full ${
          done ? "bg-[#2fa84f]" : current ? "border-[3px] border-gold" : "border-2 border-white/25"
        }`}
      >
        {done && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l5 5L20 7" />
          </svg>
        )}
      </span>
      <span>
        <b className={done || current ? "text-white" : "text-muted"}>{title}</b>
        <span className="sr-only">{done ? " (เสร็จแล้ว)" : current ? " (ขั้นตอนปัจจุบัน)" : ""}</span>
        {children && (
          <>
            <br />
            <span className="text-sm text-[#d5dce6]">{children}</span>
          </>
        )}
      </span>
    </li>
  );
}

function OrderCard({ initial, userId }: { initial: Order; userId: string }) {
  const [order, setOrder] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState("");
  const [reason, setReason] = useState("ของไม่ตรงคำอธิบายอย่างชัดเจน");
  const [disputing, setDisputing] = useState(false);
  const isBuyer = order.buyer_id === userId;
  const status = STATUS[order.status];
  const stepIndex = ORDER_OF_STEPS.indexOf(order.status);

  // Pull payment status and the auto-release timer from the server.
  useEffect(() => {
    if (!["awaiting_payment", "shipped"].includes(initial.status)) return;
    fetch(`/api/orders/${initial.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.order && setOrder(d.order));
  }, [initial.id, initial.status]);

  const act = async (body: Record<string, string>) => {
    setError(null);
    const res = await fetch(`/api/orders/${order.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error ?? "ทำรายการไม่สำเร็จ");
    else {
      setOrder(data.order);
      setDisputing(false);
    }
  };

  return (
    <section className="glass-strong flex flex-col gap-4 rounded-[30px] p-5.5">
      <div className="flex flex-wrap items-center gap-3.5">
        <div className="flex min-w-0 flex-[1_1_200px] flex-col">
          <span className="text-xs text-gold-soft">{isBuyer ? "คุณเป็นผู้ซื้อ" : "คุณเป็นผู้ขาย"}</span>
          <span className="font-display text-lg font-semibold text-white">{order.title}</span>
          <span className="text-sm text-[#d5dce6]">
            #{order.id.slice(0, 8).toUpperCase()} · {formatBaht(order.amount)} บาท
          </span>
        </div>
        <span className={`badge badge-${status.tone}`}>{status.label}</span>
      </div>

      {!["cancelled", "refunded"].includes(order.status) && (
        <ol className="flex flex-col">
          <Step done={stepIndex > 0 || order.status === "dispute"} current={order.status === "awaiting_payment"} title="ชำระเงิน">
            {order.status === "awaiting_payment" ? "รอการชำระผ่าน PromptPay" : "เงินอยู่ในระบบกักเงิน ผู้ขายยังไม่ได้รับ"}
          </Step>
          <Step done={stepIndex > 1} current={order.status === "held"} title="ผู้ขายส่งของ">
            {order.tracking_number ? `เลขพัสดุ ${order.tracking_number}` : isBuyer ? "รอผู้ขายส่งของ" : "แพ็กของ แล้วใส่เลขพัสดุ"}
          </Step>
          <Step done={order.status === "released"} current={order.status === "shipped" || order.status === "dispute"} title="ผู้ซื้อตรวจสินค้า">
            {order.status === "shipped" && order.release_after && (
              <>
                ถ้าไม่มีเคลม ระบบปล่อยเงินให้ผู้ขายอัตโนมัติใน <Countdown until={order.release_after} />
              </>
            )}
            {order.status === "dispute" && `เคส: ${order.dispute_reason} · ทีมตรวจหลักฐานจากทั้งสองฝ่าย และอุทธรณ์ได้`}
            {order.status === "released" && "เสร็จสมบูรณ์"}
          </Step>
        </ol>
      )}

      {error && <p className="rounded-2xl bg-[rgba(255,120,100,0.15)] px-3.5 py-2.5 text-sm text-[#ffd6cf]">{error}</p>}

      {!isBuyer && order.status === "held" && (
        <form
          className="flex flex-wrap gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            act({ action: "ship", trackingNumber: tracking });
          }}
        >
          <label htmlFor={`trk-${order.id}`} className="sr-only">
            เลขพัสดุ
          </label>
          <input id={`trk-${order.id}`} className="field flex-[2_1_200px]" placeholder="เลขพัสดุ" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <button type="submit" className="btn-gold flex-[1_1_140px]">
            ยืนยันส่งของแล้ว
          </button>
        </form>
      )}

      {isBuyer && ["held", "shipped"].includes(order.status) && !disputing && (
        <div className="flex flex-wrap gap-2.5">
          {order.status === "shipped" && (
            <button type="button" className="btn-gold min-h-[52px] flex-[2_1_200px]" onClick={() => act({ action: "confirm" })}>
              ได้รับของแล้ว ปล่อยเงินให้ผู้ขาย
            </button>
          )}
          <button type="button" className="btn-glass min-h-[52px] flex-[1_1_160px]" onClick={() => setDisputing(true)}>
            มีปัญหา? เปิดเคส
          </button>
        </div>
      )}

      {disputing && (
        <form
          className="glass-dark flex flex-col gap-3 rounded-[24px] p-4.5"
          onSubmit={(e) => {
            e.preventDefault();
            act({ action: "dispute", reason });
          }}
        >
          <label htmlFor={`reason-${order.id}`} className="font-semibold text-white">
            ปัญหาคืออะไร
          </label>
          <select id={`reason-${order.id}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option>ของไม่ตรงคำอธิบายอย่างชัดเจน</option>
            <option>ไม่ได้รับของ</option>
          </select>
          <p className="text-sm text-muted">ทั้งสองฝ่ายเห็นหลักฐานชุดเดียวกัน เงินยังถูกกักไว้จนกว่าจะตัดสิน</p>
          <div className="flex flex-wrap gap-2.5">
            <button type="submit" className="btn-gold">
              ส่งเคส
            </button>
            <button type="button" className="btn-glass" onClick={() => setDisputing(false)}>
              ยกเลิก
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function OrdersPage() {
  const { user, ready } = useUser();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const supabase = getSupabase();

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(50);
    setOrders((data as Order[]) ?? []);
  }, [supabase, user]);

  useEffect(() => {
    queueMicrotask(load);
  }, [load]);

  let body: React.ReactNode;
  if (!supabase) {
    body = <div className="glass rounded-3xl p-8 text-center text-[#d5dce6]">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (ready && !user) {
    body = (
      <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
        <p className="text-white">เข้าสู่ระบบเพื่อดูคำสั่งซื้อ</p>
        <Link href="/login?next=/orders" className="btn-gold">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (orders === null) {
    body = <div className="min-h-40" />;
  } else if (!orders.length) {
    body = (
      <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
        <p className="text-white">ยังไม่มีคำสั่งซื้อ</p>
        <Link href="/" className="btn-gold">
          ไปเลือกของ
        </Link>
      </div>
    );
  } else {
    body = orders.map((o) => <OrderCard key={o.id} initial={o} userId={user!.id} />);
  }

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-5 px-[clamp(12px,3vw,32px)] pt-7 pb-14">
      <h1 className="font-display text-[clamp(26px,3.6vw,40px)] font-bold text-white">คำสั่งซื้อของฉัน</h1>
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_440px] flex-col gap-4">{body}</div>
        <aside className="glass flex min-w-0 flex-[1_1_280px] flex-col gap-3 rounded-[28px] p-5">
          <h2 className="font-display text-lg font-semibold text-gold-soft">เงินของคุณปลอดภัยอย่างไร</h2>
          <p className="text-sm text-[#d5dce6]">ไม่ให้เงินเคลื่อน ก่อนมีหลักฐาน และไม่มีฝ่ายไหนมีอำนาจเด็ดขาดในข้อพิพาท</p>
          <ul className="list-disc pl-5 text-sm text-[#d5dce6]">
            <li>คุ้มครองกรณีไม่ได้รับของ</li>
            <li>คุ้มครองกรณีของไม่ตรงคำอธิบายอย่างชัดเจน</li>
            <li>ฝ่ายที่ผิดเป็นคนจ่ายค่าส่งคืน</li>
          </ul>
          <p className="text-xs text-muted">ระยะทดสอบ: ใช้ Opn โหมดทดสอบ ไม่มีการตัดเงินจริง</p>
        </aside>
      </div>
    </main>
  );
}
