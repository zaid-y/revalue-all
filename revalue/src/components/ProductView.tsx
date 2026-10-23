"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useListing, useUser } from "@/lib/data";
import { formatBaht, priceBadge } from "@/lib/listings";
import SaveButton from "./SaveButton";
import ShareButton from "./ShareButton";
import Tilt from "./Tilt";

type Checkout = { orderId: string; qrUrl: string | null; expiresAt?: string };

function PromptPayDialog({ checkout, onClose }: { checkout: Checkout; onClose: () => void }) {
  const router = useRouter();
  const [status, setStatus] = useState("awaiting_payment");

  // Poll the order until Opn reports the payment (or it expires).
  useEffect(() => {
    const t = setInterval(async () => {
      const res = await fetch(`/api/orders/${checkout.orderId}`);
      if (!res.ok) return;
      const { order } = await res.json();
      setStatus(order.status);
      if (order.status !== "awaiting_payment") {
        clearInterval(t);
        if (order.status === "held") router.push("/orders");
      }
    }, 4000);
    return () => clearInterval(t);
  }, [checkout.orderId, router]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pp-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="glass-strong flex w-full max-w-sm flex-col items-center gap-4 rounded-[30px] bg-[#0e2a3a]/90 p-6 text-center">
        <h2 id="pp-title" className="font-display text-xl font-semibold text-white">
          สแกนจ่ายด้วย PromptPay
        </h2>
        {checkout.qrUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={checkout.qrUrl} alt="QR PromptPay สำหรับชำระเงิน" className="w-64 rounded-2xl bg-white p-2" />
        ) : (
          <p className="text-muted">ไม่พบ QR ลองใหม่อีกครั้ง</p>
        )}
        <p aria-live="polite" className="text-sm text-[#d5dce6]">
          {status === "awaiting_payment" && "รอการชำระเงิน… หน้านี้จะไปต่อเองเมื่อจ่ายแล้ว"}
          {status === "cancelled" && "การชำระเงินหมดเวลาหรือไม่สำเร็จ สินค้ากลับไปขายตามปกติ"}
        </p>
        <p className="text-xs text-muted">โหมดทดสอบ: ไม่มีการตัดเงินจริง กด “Mark as paid” ใน Opn Dashboard เพื่อจำลองการจ่าย</p>
        <button type="button" className="btn-glass" onClick={onClose}>
          ปิด
        </button>
      </div>
    </div>
  );
}

export default function ProductView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const listing = useListing(id);
  const { user } = useUser();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (listing === undefined) return <main className="min-h-[60vh]" />;

  if (!listing) {
    return (
      <main className="mx-auto max-w-[1200px] px-[clamp(12px,3vw,32px)] py-14">
        <div className="glass rounded-3xl p-8 text-center">
          <p className="text-white">ไม่พบสินค้านี้</p>
          <Link href="/" className="btn-gold mt-4">
            กลับหน้าแรก
          </Link>
        </div>
      </main>
    );
  }

  const badge = priceBadge(listing.price, listing.marketLow, listing.marketHigh);
  const isMine = Boolean(user && listing.sellerId === user.id);
  const unavailable = listing.status && listing.status !== "active";

  const buy = async () => {
    if (!user) {
      router.push(`/login?next=/product/${id}`);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId: listing.id }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "ซื้อไม่สำเร็จ");
      return;
    }
    setCheckout(data);
  };

  let buyLabel = "ซื้อเลย · จ่ายผ่าน PromptPay";
  if (listing.sample) buyLabel = "ประกาศตัวอย่าง ซื้อไม่ได้";
  else if (isMine) buyLabel = "นี่คือประกาศของคุณ";
  else if (unavailable) buyLabel = listing.status === "sold" ? "ขายแล้ว" : "มีคนกำลังซื้ออยู่";
  else if (busy) buyLabel = "กำลังสร้างการชำระเงิน…";

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[clamp(12px,3vw,32px)] pt-6 pb-14">
      <Link href="/" className="flex min-h-11 items-center gap-1.5 self-start text-[#d5dce6]">
        ← กลับไปผลการค้นหา
      </Link>

      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="รูปสินค้า" className="flex min-w-0 flex-[1_1_360px] flex-col gap-2.5">
          <Tilt max={8}>
            {listing.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={listing.photoUrl} alt={listing.title} className="aspect-square w-full rounded-[28px] border border-white/20 object-cover shadow-[0_30px_60px_rgba(0,0,0,0.35)]" />
            ) : (
              <div className="flex aspect-square items-center justify-center rounded-[28px] border border-white/20 bg-[linear-gradient(160deg,rgba(255,255,255,0.14),rgba(255,255,255,0.04))] text-sm text-muted shadow-[0_30px_60px_rgba(0,0,0,0.35)]">
                [รูปสินค้า]
              </div>
            )}
          </Tilt>
        </section>

        <section className="glass-strong flex min-w-0 flex-[1_1_380px] flex-col gap-3.5 rounded-[30px] p-5.5">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-[clamp(22px,2.6vw,30px)] leading-snug font-semibold text-white">{listing.title}</h1>
            <div className="flex flex-none gap-2">
              {!listing.sample && <SaveButton listingId={listing.id} />}
              <ShareButton title={listing.title} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display text-[34px] font-bold text-white">{formatBaht(listing.price)} บาท</span>
            <span className={`badge badge-${badge.tone}`}>{badge.label}</span>
          </div>
          <span className="text-sm text-[#d5dce6]">
            ช่วงราคาตลาดของสินค้าแบบนี้ {formatBaht(listing.marketLow)}–{formatBaht(listing.marketHigh)} บาท (AI ประมาณการ)
          </span>
          {badge.tone === "warn" && (
            <p className="rounded-2xl border border-[rgba(255,150,130,0.45)] bg-[rgba(255,120,100,0.12)] px-3.5 py-3 text-sm text-[#ffd6cf]">
              ราคานี้ถูกกว่าตลาดมากผิดปกติ ถ้าผู้ขายชวนให้โอนเงินหรือคุยนอกระบบ อย่าทำตาม และกดรายงานได้เลย
            </p>
          )}

          <div className="glass-dark flex items-center gap-3 rounded-[20px] p-3">
            <div aria-hidden="true" className="font-display flex h-11 w-11 flex-none items-center justify-center rounded-full bg-white/15 font-semibold text-white">
              {listing.seller.name.replace(/[[\]]/g, "").charAt(0) || "ผ"}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold text-white">{isMine ? "คุณ (ประกาศของคุณ)" : listing.seller.name}</span>
              <span className="text-[13px] text-[#d5dce6]">ขายสำเร็จ {listing.seller.sales} ครั้ง</span>
            </div>
            {listing.seller.verified ? (
              <span className="badge badge-neutral text-gold-soft">ยืนยันตัวตน</span>
            ) : (
              <span className="badge badge-warn">ยังไม่ยืนยันตัวตน</span>
            )}
          </div>

          <div className="glass-dark flex flex-col gap-1.5 rounded-[20px] px-4 py-3.5">
            <span className="text-[13px] font-semibold text-gold-soft">ก่อนกดซื้อ เห็นครบ</span>
            <div className="flex justify-between">
              <span className="text-[#d5dce6]">ราคาสินค้า</span>
              <span className="text-white">{formatBaht(listing.price)} บาท</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#d5dce6]">ค่าส่ง</span>
              <span className="text-white">นัดรับในแคมปัส / ตกลงกับผู้ขาย</span>
            </div>
            <div className="flex justify-between border-t border-white/15 pt-1.5">
              <b className="text-white">ยอดชำระ</b>
              <b className="text-[#f3c64a]">{formatBaht(listing.price)} บาท</b>
            </div>
            <span className="text-[13px] text-muted">ตรวจสินค้าได้ 72 ชม. หลังผู้ขายส่งของ ถ้าไม่มีเคลม ระบบปล่อยเงินให้ผู้ขายอัตโนมัติ</span>
          </div>

          <p className="rounded-[18px] border border-[rgba(110,220,140,0.3)] bg-[rgba(110,220,140,0.1)] px-3.5 py-3 text-sm text-[#d9f3df]">
            เงินถูกกักไว้ในระบบจนคุณยืนยันรับของ ถ้าของไม่มาหรือไม่ตรงคำอธิบาย เปิดเคสขอคืนเงินได้
          </p>

          {error && <p className="rounded-2xl bg-[rgba(255,120,100,0.15)] px-3.5 py-2.5 text-sm text-[#ffd6cf]">{error}</p>}

          <button
            type="button"
            className="btn-gold min-h-[54px] text-lg"
            onClick={buy}
            disabled={busy || isMine || Boolean(listing.sample) || Boolean(unavailable)}
          >
            {buyLabel}
          </button>
        </section>
      </div>

      <section className="glass flex flex-col gap-2.5 rounded-[28px] p-5.5">
        <h2 className="font-display text-xl font-semibold text-white">รายละเอียด</h2>
        <p className="text-[#d5dce6]">{listing.description}</p>
        <p className="text-sm text-muted">
          หมวด: {listing.category} · สภาพ: {listing.condition}
          {listing.weightKg ? ` · น้ำหนักประมาณ ${listing.weightKg} กก.` : ""}
        </p>
      </section>

      {checkout && <PromptPayDialog checkout={checkout} onClose={() => setCheckout(null)} />}
    </main>
  );
}
