"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useUser } from "@/lib/data";
import { getSupabase } from "@/lib/supabase/client";

export default function AccountButton() {
  const { user, ready } = useUser();
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  const supabase = getSupabase();
  const close = () => {
    if (menu.current) menu.current.open = false;
  };

  if (!supabase || !ready) return null;

  if (!user) {
    return (
      <Link href="/login" className="btn-glass">
        เข้าสู่ระบบ
      </Link>
    );
  }

  const initial = (user.email ?? "?").charAt(0).toUpperCase();

  return (
    <details ref={menu} className="relative">
      <summary
        aria-label="เมนูบัญชี"
        className="font-display flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-white/25 bg-[linear-gradient(145deg,#f3d57a,#c8901a)] font-bold text-navy [&::-webkit-details-marker]:hidden"
      >
        {initial}
      </summary>
      <div onClick={close} className="glass-strong absolute right-0 z-30 mt-2 flex w-56 flex-col gap-1 rounded-2xl bg-[#0e2a3a]/90 p-2">
        <p className="truncate px-3 py-2 text-xs text-muted">{user.email}</p>
        <Link href="/my-listings" className="rounded-xl px-3 py-2.5 text-white hover:bg-white/10">
          ประกาศของฉัน
        </Link>
        <Link href="/saved" className="rounded-xl px-3 py-2.5 text-white hover:bg-white/10">
          ที่บันทึกไว้
        </Link>
        <Link href="/orders" className="rounded-xl px-3 py-2.5 text-white hover:bg-white/10">
          คำสั่งซื้อ
        </Link>
        <Link href="/settings" className="rounded-xl px-3 py-2.5 text-white hover:bg-white/10">
          ตั้งค่า
        </Link>
        <button
          type="button"
          className="rounded-xl px-3 py-2.5 text-left text-[#ffb8aa] hover:bg-white/10"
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
