"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@/lib/data";
import { formatBaht } from "@/lib/listings";
import { getSupabase } from "@/lib/supabase/client";
import Breadcrumb from "@/components/Breadcrumb";
import { ChatForOrder } from "@/components/ChatWithSeller";

type Order = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  title: string;
  amount: number;
  status: "awaiting_payment" | "held" | "shipped" | "released" | "dispute" | "refunded" | "cancelled";
  tracking_number: string | null;
  dispute_reason: string | null;
  release_after: string | null;
  created_at: string;
  buyer_fee: number;
  payout_to: "seller" | "buyer" | null;
  payout_amount: number | null;
  payout_status: "waiting_account" | "queued" | "paid" | "failed" | null;
};

// Where the money is after the order ends, from the point of view of the person reading it.
function payoutText(o: Order, isBuyer: boolean): { text: string; tone: string; needsAccount: boolean } | null {
  if (!o.payout_to || !o.payout_status) return null;
  const mine = (o.payout_to === "buyer") === isBuyer;
  const amount = `฿${formatBaht(o.payout_amount ?? 0)}`;
  const who = o.payout_to === "buyer" ? "คืนเงินให้ผู้ซื้อ" : "โอนเงินให้ผู้ขาย";
  switch (o.payout_status) {
    case "waiting_account":
      return mine
        ? { text: `รอคุณเพิ่มบัญชีรับเงิน เพื่อรับ ${amount}`, tone: "warn", needsAccount: true }
        : { text: `${who} ${amount} · รออีกฝ่ายเพิ่มบัญชีรับเงิน`, tone: "neutral", needsAccount: false };
    case "queued":
      return { text: `${who} ${amount} · กำลังโอน (1–2 วันทำการ)`, tone: "high", needsAccount: false };
    case "paid":
      return { text: `${who} ${amount} แล้ว`, tone: "fair", needsAccount: false };
    case "failed":
      return { text: `${who} ${amount} ไม่สำเร็จ · ระบบจะลองใหม่ หรือตรวจบัญชีรับเงิน`, tone: "warn", needsAccount: mine };
  }
}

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
    <b className="text-fg">
      {Math.floor(left / 3_600_000)}:{String(Math.floor((left % 3_600_000) / 60_000)).padStart(2, "0")} ชม.
    </b>
  );
}

function Step({ done, current, title, children }: { done: boolean; current: boolean; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-4 pb-4 last:pb-0">
      <span
        aria-hidden="true"
        className={`flex h-7 w-7 flex-none items-center justify-center rounded-full ${
          done ? "bg-inverse text-on-inverse" : current ? "border-[3px] border-fg" : "border-2 border-line-strong"
        }`}
      >
        {done && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l5 5L20 7" />
          </svg>
        )}
      </span>
      <span>
        <b className={done || current ? "font-semibold" : "font-medium text-fg-muted"}>{title}</b>
        <span className="sr-only">{done ? " (เสร็จแล้ว)" : current ? " (ขั้นตอนปัจจุบัน)" : ""}</span>
        {children && (
          <>
            <br />
            <span className="text-sm text-fg-muted">{children}</span>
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
  const payout = payoutText(order, isBuyer);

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
    <section className="flex flex-col gap-6 rounded-2xl border border-line p-6">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-[1_1_200px] flex-col">
          <span className="text-sm font-medium text-fg-muted">{isBuyer ? "คุณเป็นผู้ซื้อ" : "คุณเป็นผู้ขาย"}</span>
          <span className="type-h3">{order.title}</span>
          <span className="text-sm text-fg-muted">
            #{order.id.slice(0, 8).toUpperCase()} · ฿{formatBaht(order.amount)}
            {isBuyer && order.buyer_fee > 0 && ` + ค่าคุ้มครอง ฿${formatBaht(order.buyer_fee)}`}
          </span>
        </div>
        <span className={`tone-${status.tone} text-sm font-semibold`}>{status.label}</span>
      </div>

      {order.status !== "awaiting_payment" && order.status !== "cancelled" && <ChatForOrder order={order} />}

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

      {payout && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-surface p-4 text-sm">
          <span className={`tone-${payout.tone} font-semibold`}>{payout.text}</span>
          {payout.needsAccount && (
            <Link href="/settings#payout" className="underline underline-offset-2">
              เพิ่มบัญชีรับเงิน
            </Link>
          )}
        </p>
      )}

      {error && <p className="tone-warn rounded-lg bg-surface p-4 text-sm">{error}</p>}

      {!isBuyer && order.status === "held" && (
        <form
          className="flex flex-wrap gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            act({ action: "ship", trackingNumber: tracking });
          }}
        >
          <label htmlFor={`trk-${order.id}`} className="sr-only">
            เลขพัสดุ
          </label>
          <input id={`trk-${order.id}`} className="field flex-[2_1_200px]" placeholder="เลขพัสดุ" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <button type="submit" className="btn-solid flex-[1_1_140px]">
            ยืนยันส่งของแล้ว
          </button>
        </form>
      )}

      {isBuyer && ["held", "shipped"].includes(order.status) && !disputing && (
        <div className="flex flex-wrap gap-4">
          {order.status === "shipped" && (
            <button type="button" className="btn-solid min-h-14 flex-[2_1_200px]" onClick={() => act({ action: "confirm" })}>
              ได้รับของแล้ว ปล่อยเงินให้ผู้ขาย
            </button>
          )}
          <button type="button" className="btn-outline min-h-14 flex-[1_1_160px]" onClick={() => setDisputing(true)}>
            มีปัญหา? เปิดเคส
          </button>
        </div>
      )}

      {disputing && (
        <form
          className="flex flex-col gap-4 rounded-xl bg-surface p-6"
          onSubmit={(e) => {
            e.preventDefault();
            act({ action: "dispute", reason });
          }}
        >
          <label htmlFor={`reason-${order.id}`} className="font-semibold">
            ปัญหาคืออะไร
          </label>
          <select id={`reason-${order.id}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option>ของไม่ตรงคำอธิบายอย่างชัดเจน</option>
            <option>ไม่ได้รับของ</option>
          </select>
          <p className="text-sm text-fg-muted">ทั้งสองฝ่ายเห็นหลักฐานชุดเดียวกัน เงินยังถูกกักไว้จนกว่าจะตัดสิน</p>
          <div className="flex flex-wrap gap-4">
            <button type="submit" className="btn-solid">
              ส่งเคส
            </button>
            <button type="button" className="btn-outline" onClick={() => setDisputing(false)}>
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
    body = <div className="rounded-2xl border border-line p-8 text-center text-fg-muted">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (ready && !user) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบเพื่อดูคำสั่งซื้อ</p>
        <Link href="/login?next=/orders" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (orders === null) {
    body = <div className="min-h-40" />;
  } else if (!orders.length) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">ยังไม่มีคำสั่งซื้อ</p>
        <Link href="/" className="btn-solid">
          ไปเลือกของ
        </Link>
      </div>
    );
  } else {
    body = orders.map((o) => <OrderCard key={o.id} initial={o} userId={user!.id} />);
  }

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "คำสั่งซื้อของฉัน" }]} />
        <h1 className="type-h1">คำสั่งซื้อของฉัน</h1>
      </div>
      <div className="grid-12 items-start gap-y-6">
        <div className="col-span-full flex min-w-0 flex-col lg:col-span-8 gap-4">{body}</div>
        <aside className="col-span-full flex min-w-0 lg:col-span-4 flex-col gap-4 rounded-2xl bg-surface p-6">
          <h2 className="type-h3">เงินของคุณปลอดภัยอย่างไร</h2>
          <p className="text-sm text-fg-muted">ไม่ให้เงินเคลื่อน ก่อนมีหลักฐาน และไม่มีฝ่ายไหนมีอำนาจเด็ดขาดในข้อพิพาท</p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>คุ้มครองกรณีไม่ได้รับของ</li>
            <li>คุ้มครองกรณีของไม่ตรงคำอธิบายอย่างชัดเจน</li>
            <li>ฝ่ายที่ผิดเป็นคนจ่ายค่าส่งคืน</li>
          </ul>
          <p className="text-xs text-fg-muted">ระยะทดสอบ: ใช้ Opn โหมดทดสอบ ไม่มีการตัดเงินจริง</p>
        </aside>
      </div>
    </main>
  );
}
