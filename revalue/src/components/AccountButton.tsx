"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useStaff, useUser } from "@/lib/data";
import { getSupabase } from "@/lib/supabase/client";
import { useNotifications, useVerified } from "@/lib/community";
import { NotifyDot } from "./CommunityParts";

export default function AccountButton() {
  const { user, ready } = useUser();
  const { admin: isAdmin, head: isHead } = useStaff();
  const notes = useNotifications();
  // Seller pages only for verified sellers (staff count as verified); hidden while still checking.
  const { verified, ready: verifyReady } = useVerified(user?.id);
  const seller = verifyReady && (verified || isAdmin);
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  const supabase = getSupabase();
  const close = () => {
    if (menu.current) menu.current.open = false;
  };

  // Always offer sign-in when nobody is signed in. Without Supabase, /login explains that
  // accounts aren't connected yet instead of the button silently disappearing.
  if (!supabase || (ready && !user)) {
    return (
      <Link href="/login" className="btn-outline min-h-11 px-4 text-sm">
        เข้าสู่ระบบ
      </Link>
    );
  }

  // Still checking the session: hold the space so the header doesn't jump.
  if (!user) return <span aria-hidden="true" className="inline-block h-11 w-11" />;

  const initial = (user.email ?? "?").charAt(0).toUpperCase();

  return (
    <details ref={menu} className="relative">
      <summary
        aria-label={notes.chat || notes.orders ? "เมนูบัญชี · มีเรื่องใหม่" : "เมนูบัญชี"}
        className="font-display relative flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full bg-inverse font-bold text-on-inverse [&::-webkit-details-marker]:hidden"
      >
        {initial}
        {(notes.chat || notes.orders) && <NotifyDot label="มีเรื่องใหม่" />}
      </summary>
      <div onClick={close} className="absolute right-0 z-30 mt-2 flex w-56 flex-col gap-1 rounded-2xl border border-line bg-page p-2 shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
        <p className="truncate px-4 py-2 text-xs text-fg-muted">{user.email}</p>
        {seller && (
          <Link href="/my-listings" className="flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
            ประกาศของฉัน
          </Link>
        )}
        <Link href="/saved" className="flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
          ที่บันทึกไว้
        </Link>
        {seller && (
          <Link href="/seller" className="flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
            ร้านของฉัน
          </Link>
        )}
        {/* Only for people who aren't verified yet (staff are verified automatically). */}
        {verifyReady && !seller && (
          <Link href="/seller/verify" className="flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
            ยืนยันตัวตนผู้ขาย
          </Link>
        )}
        <Link href="/chat" className="relative flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
          แชต
          {notes.chat && <NotifyDot label="มีข้อความใหม่" className="top-1/2 right-4 -translate-y-1/2" />}
        </Link>
        <Link href="/orders" className="relative flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
          คำสั่งซื้อ
          {notes.orders && <NotifyDot label="มีคำสั่งซื้อรอคุณดำเนินการ" className="top-1/2 right-4 -translate-y-1/2" />}
        </Link>
        <Link href="/wallet" className="flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
          กระเป๋าคอยน์
        </Link>
        <Link href="/settings" className="flex min-h-12 items-center rounded-xl px-4 py-2 text-fg hover:bg-surface">
          ตั้งค่า
        </Link>
        {isAdmin && (
          <Link href="/admin" className="flex min-h-12 items-center rounded-xl px-4 py-2 font-semibold text-fg hover:bg-surface">
            ผู้ดูแลระบบ
          </Link>
        )}
        {isHead && (
          <Link href="/admin/customers" className="flex min-h-12 items-center rounded-xl px-4 py-2 font-semibold text-fg hover:bg-surface">
            จัดการลูกค้า
          </Link>
        )}
        <button
          type="button"
          className="tone-warn flex min-h-12 items-center rounded-xl px-4 py-2 text-left hover:bg-surface"
          onClick={async () => {
            await supabase.auth.signOut();
            router.replace("/");
            router.refresh();
          }}
        >
          ออกจากระบบ
        </button>
      </div>
    </details>
  );
}
