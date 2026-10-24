"use client";

import { useState } from "react";
import { decideKyc, useKycQueue, type Kyc } from "@/lib/community";
import { useIsAdmin } from "@/lib/data";
import { getSupabase } from "@/lib/supabase/client";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";
import { MockNote, day, when } from "@/components/CommunityParts";
import { ageOn, formatLaserId } from "@/lib/sellerRules";

const REASONS = ["รูปบัตรไม่ชัด อ่านไม่ออก", "หน้าในเซลฟี่ไม่ตรงกับบัตร", "ชื่อไม่ตรงกับบัตร", "บัตรหมดอายุ", "รหัสหลังบัตรตรวจไม่ผ่าน", "ชื่อบัญชีรับเงินไม่ตรงกับบัตร", "เอกสารบริษัทไม่ครบหรือไม่ชัด"];

function Card({ k, onDecided }: { k: Kyc; onDecided: () => Promise<void> }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [error, setError] = useState<string | null>(null);
  const decide = async (status: "approved" | "rejected") => {
    try {
      await decideKyc(k.userId, status, status === "rejected" ? reason : undefined);
      await onDecided();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col">
          <b className="type-h3">{k.fullName}</b>
          <span className="text-sm text-fg-muted">
            ชื่อในเว็บ: {k.displayName} · เลขบัตร {k.idMasked} · ส่งเมื่อ {when(k.createdAt)}
            {k.sample && " · ตัวอย่าง"}
          </span>
        </div>
        <span className={`text-sm font-semibold ${k.status === "approved" ? "tone-fair" : k.status === "rejected" ? "tone-warn" : "tone-high"}`}>
          {k.status === "approved" ? "อนุมัติแล้ว" : k.status === "rejected" ? `ไม่ผ่าน: ${k.reason}` : "รอตรวจ"}
        </span>
      </div>
      {/* Details from the fuller form (IDENTITY.md); older requests don't have them. */}
      {(k.birthDate || k.laserId || k.phone || k.shopName || k.kind === "company") && (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {[
            ["ขายในนาม", k.kind === "company" ? `นิติบุคคล · ${k.companyName ?? "-"} (${k.companyId ?? "-"})` : "บุคคลธรรมดา"],
            ["วันเกิด", k.birthDate ? `${day(k.birthDate)} · อายุ ${ageOn(k.birthDate, new Date()) ?? "-"} ปี` : "-"],
            ["รหัสหลังบัตร", k.laserId ? formatLaserId(k.laserId) : "-"],
            ["ชื่อร้าน", k.shopName ?? "-"],
            ["เบอร์มือถือ", k.phone ?? "-"],
            ["ที่อยู่", k.address ?? "-"],
          ].map(([label, value]) => (
            <div key={label} className="flex min-w-0 gap-2">
              <dt className="flex-none text-fg-muted">{label}:</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="grid grid-cols-2 gap-4">
        {[
          { src: k.idPhoto, alt: `หน้าบัตรของ ${k.fullName}`, label: "หน้าบัตร" },
          ...(k.idBackPhoto !== undefined ? [{ src: k.idBackPhoto, alt: `หลังบัตรของ ${k.fullName}`, label: "หลังบัตร" }] : []),
          ...(k.facePhoto !== undefined ? [{ src: k.facePhoto, alt: `รูปหน้าตรงของ ${k.fullName}`, label: "หน้าตรง" }] : []),
          { src: k.selfie, alt: `เซลฟี่คู่บัตรของ ${k.fullName}`, label: "เซลฟี่คู่บัตร" },
          ...(k.companyCert !== undefined ? [{ src: k.companyCert, alt: `หนังสือรับรองของ ${k.companyName}`, label: "หนังสือรับรองบริษัท" }] : []),
          ...(k.signerIdCopy !== undefined ? [{ src: k.signerIdCopy, alt: `สำเนาบัตรผู้มีอำนาจลงนาม`, label: "สำเนาบัตรผู้มีอำนาจลงนาม" }] : []),
        ].map((p) => (
          <figure key={p.label} className="flex flex-col gap-1">
            {p.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.src} alt={p.alt} className="aspect-[4/3] w-full rounded-xl border border-line object-cover" />
            ) : (
              <p className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line p-4 text-center text-sm text-fg-muted">ลบรูปแล้วหลังตัดสิน</p>
            )}
            <figcaption className="text-sm text-fg-muted">{p.label}</figcaption>
          </figure>
        ))}
      </div>
      <ul className="list-disc space-y-1 pl-6 text-sm">
        <li>ชื่อบนบัตรตรงกับชื่อที่กรอก</li>
        <li>หน้าในเซลฟี่ตรงกับรูปบนบัตร</li>
        <li>บัตรยังไม่หมดอายุ ไม่มีร่องรอยตัดต่อ</li>
        {k.laserId && <li>ตรวจเลขบัตร + รหัสหลังบัตรกับกรมการปกครองแล้ว บัตรยังใช้ได้</li>}
        {k.birthDate && <li>อายุตามนโยบายของทีม (ดู IDENTITY.md)</li>}
        <li>ชื่อบัญชีรับเงินตรงกับชื่อบนบัตร (หรือชื่อนิติบุคคล)</li>
        {k.kind === "company" && <li>หนังสือรับรองบริษัทอายุไม่เกิน 6 เดือน สำเนาบัตรเซ็นรับรองแล้ว</li>}
      </ul>
      {error && (
        <p role="alert" className="tone-warn text-sm">
          {error}
        </p>
      )}
      {k.status === "pending" &&
        (rejecting ? (
          <div className="flex flex-col gap-4 rounded-xl bg-surface p-4">
            <label htmlFor={`r-${k.userId}`} className="font-semibold">
              เหตุผลที่ไม่ผ่าน (ผู้ขายจะเห็น)
            </label>
            <select id={`r-${k.userId}`} className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-solid" onClick={() => decide("rejected")}>
                ยืนยันไม่ผ่าน
              </button>
              <button type="button" className="btn-outline" onClick={() => setRejecting(false)}>
                ยกเลิก
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-solid" onClick={() => decide("approved")}>
              อนุมัติ เปิดร้าน
            </button>
            <button type="button" className="btn-outline" onClick={() => setRejecting(true)}>
              ไม่ผ่าน
            </button>
          </div>
        ))}
    </li>
  );
}

export default function AdminVerifyPage() {
  const isAdmin = useIsAdmin();
  const { kyc, ready, error: loadError, reload } = useKycQueue();
  const [show, setShow] = useState<"pending" | "done">("pending");
  const allowed = isAdmin || !getSupabase(); // demo mode has no accounts
  const list = kyc.filter((k) => (show === "pending" ? k.status === "pending" : k.status !== "pending"));

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <Breadcrumb items={[{ label: "ผู้ดูแล", href: "/admin" }, { label: "ตรวจยืนยันตัวตน" }]} />
        <h1 className="type-h1">ตรวจยืนยันตัวตน</h1>
        <AdminNav current="/admin/verify" />
      </div>
      {!allowed ? (
        <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">หน้านี้สำหรับทีมงานเท่านั้น</p>
      ) : (
        <div className="grid-12 items-start gap-y-6">
          <div className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-8">
            <div role="group" aria-label="สถานะ" className="flex flex-wrap gap-2">
              {(["pending", "done"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)} className={`${show === s ? "btn-solid" : "btn-outline"} min-h-11 px-4 text-sm`}>
                  {s === "pending" ? "รอตรวจ" : "ตัดสินแล้ว"} ({kyc.filter((k) => (s === "pending") === (k.status === "pending")).length})
                </button>
              ))}
            </div>
            {loadError && (
              <p role="alert" className="tone-warn">
                {loadError}
              </p>
            )}
            {!ready ? null : list.length ? (
              <ul className="flex flex-col gap-4">
                {list.map((k) => (
                  <Card key={k.userId} k={k} onDecided={reload} />
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-line px-6 py-12 text-center type-h3">ไม่มีคำขอ{show === "pending" ? "ที่รอตรวจ" : ""}</p>
            )}
          </div>
          <aside className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-4">
            <MockNote>ระบบจริง: อนุมัติแล้วตั้ง profiles.verified = true ฝั่งเซิร์ฟเวอร์ และลบรูปบัตรหลังตรวจ</MockNote>
          </aside>
        </div>
      )}
    </main>
  );
}
