"use client";

import Link from "next/link";
import { useState } from "react";
import { useActor, useOrders, useVerified } from "@/lib/community";
import { useMyListings } from "@/lib/data";
import { formatBaht } from "@/lib/listings";
import { PAYOUT_LABEL, PENDING, sellerSummary, type SellerOrder } from "@/lib/sellerRules";
import Breadcrumb from "@/components/Breadcrumb";
import { MockNote, VerifiedBadge, day } from "@/components/CommunityParts";

type Tab = "unsold" | "sold" | "pending" | "payouts";

const ORDER_STATUS: Partial<Record<SellerOrder["status"], string>> = {
  held: "ผู้ซื้อจ่ายแล้ว · รอคุณส่งของ",
  shipped: "ส่งแล้ว · รอผู้ซื้อยืนยันรับ",
  dispute: "มีเคส · ทีมงานกำลังตรวจ",
};

const baht = (n: number) => `฿${formatBaht(n)}`;

function Tile({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <div className={`flex flex-col gap-1 rounded-2xl p-6 ${strong ? "bg-inverse text-on-inverse" : "bg-surface"}`}>
      <dt className={`text-sm ${strong ? "text-on-inverse/80" : "text-fg-muted"}`}>{label}</dt>
      <dd className="text-3xl font-semibold tabular-nums">{value}</dd>
      {note && <dd className={`text-sm ${strong ? "text-on-inverse/80" : "text-fg-muted"}`}>{note}</dd>}
    </div>
  );
}

function VerifyBanner({ userId }: { userId: string }) {
  const { verified, request } = useVerified(userId);
  if (verified) return null;
  const text =
    request?.status === "pending"
      ? "ส่งเอกสารยืนยันตัวตนแล้ว · ทีมงานตรวจภายใน 1 วันทำการ"
      : request?.status === "rejected"
        ? `ยืนยันตัวตนไม่ผ่าน: ${request.reason ?? "เอกสารไม่ชัด"} · ส่งใหม่ได้`
        : "ยืนยันตัวตนด้วยบัตรประชาชน เพื่อเปิดหน้าร้าน และให้ผู้ซื้อเห็นป้าย “ยืนยันตัวตนแล้ว”";
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line-strong p-6">
      <p className={`flex-[1_1_280px] ${request?.status === "rejected" ? "tone-warn font-semibold" : ""}`}>{text}</p>
      {request?.status !== "pending" && (
        <Link href="/seller/verify" className="btn-solid">
          {request ? "ส่งเอกสารใหม่" : "ยืนยันตัวตน"}
        </Link>
      )}
    </div>
  );
}

function OrderRow({ o, right }: { o: SellerOrder; right: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
      <span className="flex min-w-0 flex-[1_1_220px] flex-col">
        <b className="truncate font-semibold">{o.title}</b>
        <span className="text-sm text-fg-muted">
          #{o.id.slice(0, 8).toUpperCase()} · {day(o.released_at ?? o.shipped_at ?? o.created_at)}
        </span>
      </span>
      {right}
    </li>
  );
}

export default function SellerDashboard() {
  const { actor, ready } = useActor();
  const { orders } = useOrders(actor);
  const { listings } = useMyListings(actor && !actor.demo ? actor.id : undefined);
  const { verified } = useVerified(actor?.id);
  const [tab, setTab] = useState<Tab>("unsold");

  if (!ready) return <main className="page-width min-h-[60vh] pt-8" />;
  if (!actor)
    return (
      <main className="page-width flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="type-h1">ร้านของฉัน</h1>
        <p className="text-fg-muted">เข้าสู่ระบบเพื่อดูยอดขายและจัดการร้าน</p>
        <Link href="/login?next=/seller" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </main>
    );

  const selling = (orders ?? []).filter((o) => o.seller_id === actor.id);
  const s = sellerSummary(selling);
  const unsold = (listings ?? []).filter((l) => (l.status ?? "active") === "active" || l.status === "reserved");
  const pending = selling.filter((o) => PENDING.includes(o.status));
  const TABS: { id: Tab; label: string }[] = [
    { id: "unsold", label: `ยังขายไม่ได้ (${unsold.length})` },
    { id: "sold", label: `ขายออกแล้ว (${s.soldCount})` },
    { id: "pending", label: `รอดำเนินการ (${s.pendingCount})` },
    { id: "payouts", label: `ประวัติการโอนเงิน (${s.payouts.length})` },
  ];

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "ร้านของฉัน" }]} />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="type-h1">ร้านของฉัน</h1>
            <VerifiedBadge verified={verified} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/shop/${actor.id}`} className="btn-outline">
              ดูหน้าร้าน
            </Link>
            <Link href="/sell" className="btn-solid">
              + ลงขาย
            </Link>
          </div>
        </div>
      </div>

      <VerifyBanner userId={actor.id} />

      <section aria-labelledby="money-title" className="flex flex-col gap-4">
        <h2 id="money-title" className="type-h2">
          สรุปยอด
        </h2>
        {orders === null ? (
          <div className="min-h-40" />
        ) : (
          <>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile strong label="ขายสำเร็จทั้งหมด" value={baht(s.soldTotal)} note={`${s.soldCount} ชิ้น`} />
              <Tile label="โอนเข้าบัญชีแล้ว" value={baht(s.paidOut)} />
              <Tile label="รอโอนเข้าบัญชี" value={baht(s.transferring)} note="โอนให้อัตโนมัติ 1–2 วันทำการ" />
              <Tile label="รอดำเนินการ" value={baht(s.pendingTotal)} note={`${s.pendingCount} ชิ้น · เงินยังถูกกักไว้`} />
            </dl>
            <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border p-4 text-sm ${s.balanced ? "border-line" : "border-tone-warn"}`}>
              <b className={s.balanced ? "tone-fair" : "tone-warn"}>{s.balanced ? "✓ ยอดตรงกัน" : "ยอดไม่ตรง"}</b>
              <span className="tabular-nums">
                ขายสำเร็จ {baht(s.soldTotal)} = โอนแล้ว {baht(s.paidOut)} + รอโอน {baht(s.transferring)}
              </span>
              {!s.balanced && <span className="tone-warn">แจ้งทีมซัพพอร์ตจากแชตของคำสั่งซื้อนั้น</span>}
              <span className="text-fg-muted">ทุกตัวเลขคำนวณจากคำสั่งซื้อจริง เงินขายของโอนเข้าบัญชีอัตโนมัติ ไม่ต้องกดถอน</span>
            </div>
          </>
        )}
      </section>

      <div role="group" aria-label="รายการในร้าน" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`${tab === t.id ? "btn-solid" : "btn-outline"} min-h-11 px-4 text-sm`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid-12 items-start gap-y-8">
        <section className="col-span-full flex min-w-0 flex-col lg:col-span-8">
          {tab === "unsold" &&
            (actor.demo ? (
              <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">โหมดตัวอย่างยังไม่มีประกาศของคุณ ลองลงขายเมื่อเชื่อมต่อฐานข้อมูลแล้ว</p>
            ) : unsold.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {unsold.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
                    <Link href={`/product/${l.id}`} className="flex min-w-0 flex-[1_1_220px] flex-col hover:underline">
                      <b className="truncate font-semibold">{l.title}</b>
                      <span className="text-sm text-fg-muted">{l.status === "reserved" ? "มีคนกำลังซื้อ" : "กำลังขาย"}</span>
                    </Link>
                    <b className="tabular-nums">{baht(l.price)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
                <p className="type-h3">ไม่มีของที่ค้างขาย</p>
                <Link href="/sell" className="btn-solid">
                  ลงขายด้วยรูปเดียว
                </Link>
              </div>
            ))}

          {tab === "sold" &&
            (s.payouts.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {s.payouts.map((o) => (
                  <OrderRow key={o.id} o={o} right={<b className="tabular-nums">{baht(o.amount)}</b>} />
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ยังไม่มีของที่ขายออก</p>
            ))}

          {tab === "pending" &&
            (pending.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {pending.map((o) => (
                  <OrderRow
                    key={o.id}
                    o={o}
                    right={
                      <span className="flex flex-col items-end">
                        <b className="tabular-nums">{baht(o.amount)}</b>
                        <span className={`text-sm ${o.status === "dispute" ? "tone-warn" : "tone-high"}`}>{ORDER_STATUS[o.status]}</span>
                      </span>
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ไม่มีคำสั่งซื้อที่รอดำเนินการ</p>
            ))}

          {tab === "payouts" &&
            (s.payouts.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {s.payouts.map((o) => {
                  const p = PAYOUT_LABEL[o.payout_status ?? "none"];
                  return (
                    <OrderRow
                      key={o.id}
                      o={o}
                      right={
                        <span className="flex flex-col items-end">
                          <b className="tabular-nums">{baht(o.payout_amount ?? o.amount)}</b>
                          <span className={`tone-${p.tone} text-sm`}>{p.text}</span>
                        </span>
                      }
                    />
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ยังไม่มีการโอนเงิน</p>
            ))}
        </section>

        <aside className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-4">
          <div className="flex flex-col gap-2 rounded-2xl bg-surface p-6 text-sm">
            <h2 className="type-h3">เงินเดินทางอย่างไร</h2>
            <ol className="list-decimal space-y-1 pl-6">
              <li>ผู้ซื้อจ่าย เงินถูกกักไว้ (รอดำเนินการ)</li>
              <li>คุณส่งของพร้อมรูปในแชต</li>
              <li>ผู้ซื้อยืนยันรับ หรือครบเวลาโดยไม่มีเคส</li>
              <li>ระบบโอนเข้าบัญชีของคุณ (รอโอน → โอนแล้ว)</li>
            </ol>
            <Link href="/settings#payout" className="font-semibold underline underline-offset-2">
              ตั้งค่าบัญชีรับเงิน
            </Link>
          </div>
          {actor.demo && <MockNote>ยอดในหน้านี้เป็นคำสั่งซื้อตัวอย่าง เพราะยังไม่ได้เชื่อมต่อฐานข้อมูล</MockNote>}
        </aside>
      </div>
    </main>
  );
}
