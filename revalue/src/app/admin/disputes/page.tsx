"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@/lib/data";
import { formatBaht } from "@/lib/listings";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";

type Person = { display_name: string; verified: boolean; sales_count: number; email: string | null };
type Dispute = {
  order: {
    id: string;
    listing_id: string;
    amount: number;
    title: string;
    dispute_reason: string | null;
    tracking_number: string | null;
    opn_charge_id: string | null;
    created_at: string;
    paid_at: string | null;
    shipped_at: string | null;
  };
  listing: { title: string; description: string; condition: string; price: number; photoUrl: string | null } | null;
  buyer: Person;
  seller: Person;
};
type Decision = "release" | "refund";

const DECISION: Record<Decision, { label: string; confirm: string; done: string }> = {
  release: { label: "ปล่อยเงินให้ผู้ขาย", confirm: "ยืนยันปล่อยเงินให้ผู้ขาย", done: "ปล่อยเงินให้ผู้ขายแล้ว" },
  refund: { label: "คืนเงินผู้ซื้อ", confirm: "ยืนยันคืนเงินผู้ซื้อ", done: "คืนเงินผู้ซื้อแล้ว · ประกาศกลับมาขายได้" },
};

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }) : "-");

function PersonCell({ role, p }: { role: string; p: Person }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-sm font-medium text-fg-muted">{role}</span>
      <span className="font-semibold">
        {p.display_name}
        {p.verified && <span className="tone-fair text-sm"> · ยืนยันตัวตนแล้ว</span>}
      </span>
      <span className="text-sm break-all text-fg-muted">{p.email ?? "ไม่มีอีเมล"}</span>
      <span className="text-sm text-fg-muted">ขายสำเร็จ {p.sales_count} ครั้ง</span>
    </div>
  );
}

function DisputeCard({ d }: { d: Dispute }) {
  const [pending, setPending] = useState<Decision | null>(null);
  const [done, setDone] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { order, listing } = d;

  const decide = async (decision: Decision) => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/admin/disputes/${order.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setError(data.error ?? "ทำรายการไม่สำเร็จ");
    else setDone(decision);
    setPending(null);
  };

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-line p-6">
      <div className="flex flex-wrap items-start gap-4">
        {listing?.photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={listing.photoUrl} alt={listing.title} className="h-24 w-24 flex-none rounded-xl object-cover" />
        )}
        <div className="flex min-w-0 flex-[1_1_200px] flex-col">
          <span className="text-lg font-semibold">{order.title}</span>
          <span className="text-sm text-fg-muted">
            #{order.id.slice(0, 8).toUpperCase()} · ฿{formatBaht(order.amount)}
          </span>
          <Link href={`/product/${order.listing_id}`} className="text-sm underline underline-offset-2">
            ดูประกาศ
          </Link>
        </div>
        <span className="tone-warn text-sm font-semibold">เปิดเคส · เงินถูกกักไว้</span>
      </div>

      <div className="rounded-xl bg-surface p-4">
        <span className="text-sm font-medium text-fg-muted">ผู้ซื้อแจ้งปัญหา</span>
        <p className="font-semibold">{order.dispute_reason ?? "-"}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <PersonCell role="ผู้ซื้อ" p={d.buyer} />
        <PersonCell role="ผู้ขาย" p={d.seller} />
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">สั่งซื้อ</dt>
        <dd>{when(order.created_at)}</dd>
        <dt className="text-fg-muted">ชำระเงิน</dt>
        <dd>{when(order.paid_at)}</dd>
        <dt className="text-fg-muted">ส่งของ</dt>
        <dd>{order.shipped_at ? `${when(order.shipped_at)} · เลขพัสดุ ${order.tracking_number}` : "ผู้ขายยังไม่ได้ส่งของ"}</dd>
        <dt className="text-fg-muted">รายการชำระเงิน</dt>
        <dd className="break-all">{order.opn_charge_id ?? "-"}</dd>
      </dl>

      {listing && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">ประกาศตอนที่ซื้อ (ใช้เทียบว่าของตรงคำอธิบายไหม)</summary>
          <p className="mt-2">
            สภาพ: {listing.condition} · ราคาประกาศ ฿{formatBaht(listing.price)}
          </p>
          <p className="mt-1 whitespace-pre-line text-fg-muted">{listing.description || "ไม่มีคำอธิบาย"}</p>
        </details>
      )}

      {error && <p className="tone-warn rounded-lg bg-surface px-4 py-3 text-sm">{error}</p>}

      {done ? (
        <p className={`${done === "release" ? "tone-fair" : "tone-high"} font-semibold`} role="status">
          ตัดสินแล้ว: {DECISION[done].done}
        </p>
      ) : pending ? (
        <div className="flex flex-col gap-3 rounded-xl bg-surface p-5">
          <p className="font-semibold">{DECISION[pending].confirm}?</p>
          <p className="text-sm text-fg-muted">ตัดสินแล้วเปลี่ยนไม่ได้ ระยะทดสอบยังไม่มีการโอนเงินจริง</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-solid" disabled={busy} onClick={() => decide(pending)}>
              {busy ? "กำลังบันทึก…" : "ยืนยัน"}
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => setPending(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-solid min-h-14 flex-[1_1_180px]" onClick={() => setPending("release")}>
            {DECISION.release.label}
          </button>
          <button type="button" className="btn-outline min-h-14 flex-[1_1_180px]" onClick={() => setPending("refund")}>
            {DECISION.refund.label}
          </button>
        </div>
      )}
    </section>
  );
}

export default function AdminDisputesPage() {
  const { user, ready } = useUser();
  const [disputes, setDisputes] = useState<Dispute[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/admin/disputes");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error ?? "โหลดเคสไม่สำเร็จ");
    else setDisputes(data.disputes);
  }, [user]);

  useEffect(() => {
    queueMicrotask(load);
  }, [load]);

  let body: React.ReactNode;
  if (ready && !user) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line p-10 text-center">
        <p className="text-lg font-semibold">เข้าสู่ระบบด้วยบัญชีผู้ดูแล</p>
        <Link href="/login?next=/admin/disputes" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (error) {
    body = <div className="rounded-2xl border border-line p-8 text-center text-fg-muted">{error}</div>;
  } else if (disputes === null) {
    body = <div className="min-h-40" />;
  } else if (!disputes.length) {
    body = <div className="rounded-2xl border border-line p-10 text-center text-lg font-semibold">ไม่มีเคสที่รอตัดสิน</div>;
  } else {
    body = disputes.map((d) => <DisputeCard key={d.order.id} d={d} />);
  }

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "ผู้ดูแล" }, { label: "เคสข้อพิพาท" }]} />
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">เคสข้อพิพาท</h1>
        <AdminNav current="/admin/disputes" />
      </div>
      <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">{body}</div>
        <aside className="flex min-w-0 flex-col gap-3 rounded-2xl bg-surface p-6">
          <h2 className="text-lg font-semibold">หลักการตัดสิน</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>ไม่ได้รับของ และไม่มีเลขพัสดุ: คืนเงินผู้ซื้อ</li>
            <li>ของไม่ตรงคำอธิบายอย่างชัดเจน: เทียบกับประกาศตอนที่ซื้อ</li>
            <li>ติดต่อทั้งสองฝ่ายทางอีเมลเพื่อขอหลักฐานก่อนตัดสิน</li>
            <li>ฝ่ายที่ผิดเป็นคนจ่ายค่าส่งคืน</li>
          </ul>
          <p className="text-xs text-fg-muted">ระยะทดสอบ: การตัดสินเปลี่ยนสถานะคำสั่งซื้อเท่านั้น ยังไม่มีการโอนหรือคืนเงินจริง</p>
        </aside>
      </div>
    </main>
  );
}
