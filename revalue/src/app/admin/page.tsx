"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useCommunity } from "@/lib/community";
import { useStaff, useUser } from "@/lib/data";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";

type Counts = { withdrawals: number; slips: number; disputes: number; kyc: number; flagged: number };

// Admin home: what is waiting, one card per kind of work, each with the one button that handles it.
export default function AdminHome() {
  const { user, ready } = useUser();
  const { admin: isAdmin, head: isHead } = useStaff();
  const { tickets } = useCommunity(); // support tickets still live in this browser
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/admin/summary");
    const d = await res.json().catch(() => ({}));
    if (res.ok) setCounts(d);
    else setError(d.error ?? "โหลดไม่สำเร็จ");
  }, [user]);
  useEffect(() => {
    queueMicrotask(load);
  }, [load]);

  const support = tickets.filter((t) => t.status === "open").length;
  const tasks = counts
    ? [
        { n: counts.withdrawals, title: "คำขอถอนคอยน์", what: "ตรวจยอดและบัญชีปลายทาง แล้วอนุมัติหรือปฏิเสธ", href: "/admin/wallet", cta: "ตรวจคำขอถอน" },
        { n: counts.slips, title: "สลิปเติมคอยน์", what: "เทียบสลิปกับยอดเงิน แล้วอนุมัติหรือปฏิเสธ", href: "/admin/wallet", cta: "ตรวจสลิป" },
        { n: counts.disputes, title: "เคสข้อพิพาท", what: "ดูหลักฐานทั้งสองฝ่าย แล้วตัดสินคืนเงินหรือปล่อยเงิน", href: "/admin/disputes", cta: "ตัดสินเคส" },
        { n: counts.kyc, title: "คำขอยืนยันตัวตน", what: "ดูรูปบัตรกับเซลฟี่ แล้วอนุมัติหรือไม่อนุมัติ", href: "/admin/verify", cta: "ตรวจเอกสาร" },
        { n: counts.flagged, title: "ประกาศที่น่าสงสัย", what: "ราคาผิดปกติ หรือชวนโอนเงินนอกระบบ ดูแล้วเอาออกถ้าจำเป็น", href: "/admin/products", cta: "ดูประกาศ" },
        { n: support, title: "เรื่องจากทีมซัพพอร์ต", what: "ผู้ใช้แจ้งปัญหาเข้ามา ตอบและปิดเรื่อง", href: "/admin/support", cta: "ตอบเรื่อง" },
      ]
    : [];
  const waiting = tasks.filter((t) => t.n > 0);

  let body: React.ReactNode;
  if (!ready) body = <div className="min-h-40" />;
  else if (!user)
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบด้วยบัญชีผู้ดูแล</p>
        <Link href="/login?next=/admin" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  else if (!isAdmin) body = <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">หน้านี้สำหรับทีมงานเท่านั้น</p>;
  else if (error)
    body = (
      <p role="alert" className="tone-warn">
        {error}
      </p>
    );
  else if (!counts) body = <p className="text-fg-muted">กำลังโหลด…</p>;
  else
    body = (
      <div className="flex flex-col gap-8">
        {waiting.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-line px-6 py-16 text-center">
            <p className="type-h2">ไม่มีงานค้าง</p>
            <p className="text-fg-muted">ทุกอย่างเรียบร้อยแล้ว กลับมาดูใหม่ภายหลัง</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {waiting.map((t) => (
              <li key={t.title} className="flex flex-col gap-3 rounded-2xl border border-line p-6">
                <p className="flex items-baseline gap-3">
                  <b className="text-5xl tabular-nums">{t.n}</b>
                  <span className="type-h3">{t.title}</span>
                </p>
                <p className="flex-1 text-fg-muted">{t.what}</p>
                <Link href={t.href} className="btn-solid self-start">
                  {t.cta}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {isHead && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line p-6">
            <p>
              <b>หัวหน้าแอดมิน:</b> ปรับคอยน์ แก้ข้อมูล บล็อกบัญชี หรือเพิ่มทีมงาน ได้โดยไม่ต้องเปิด Supabase
            </p>
            <Link href="/admin/customers" className="btn-solid">
              จัดการลูกค้า
            </Link>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-surface p-6">
          <p>
            <b>ไม่แน่ใจว่าควรทำอะไรก่อน?</b> ให้หัวหน้า AI ช่วยดูและเรียงเรื่องด่วนให้
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/ai" className="btn-outline min-h-11 px-4">
              ถามหัวหน้า AI
            </Link>
            <button type="button" onClick={load} className="btn-outline min-h-11 px-4">
              รีเฟรช
            </button>
          </div>
        </div>
      </div>
    );

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <Breadcrumb items={[{ label: "ผู้ดูแล" }]} />
        <h1 className="type-h1">งานที่ต้องทำ</h1>
        <AdminNav current="/admin" />
      </div>
      {body}
    </main>
  );
}
