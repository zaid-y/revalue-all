"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNotifications, useVerified } from "@/lib/community";
import { useIsAdmin, useUser } from "@/lib/data";
import { NotifyDot } from "./CommunityParts";

const ITEMS = [
  { href: "/", label: "หน้าแรก", icon: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /> },
  { href: "/saved", label: "ที่บันทึก", icon: <path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" /> },
  { href: "/sell", label: "ลงขาย", icon: null },
  { href: "/orders", label: "คำสั่งซื้อ", icon: <><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></> },
];
const MINE = { href: "/my-listings", label: "ของฉัน", icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></> };
const CHAT = { href: "/chat", label: "แชต", icon: <path d="M4 5h16v11H9l-5 4z" /> };

// Phone-only tab bar: thumbs reach the bottom of the screen, not a header that wraps into three rows.
export default function BottomNav() {
  const pathname = usePathname();
  const notes = useNotifications();
  const { user } = useUser();
  const isAdmin = useIsAdmin();
  const { verified, ready } = useVerified(user?.id);
  // "ของฉัน" (my listings) is for verified sellers; everyone else gets chat in that spot.
  const items = [...ITEMS, user && ready && (verified || isAdmin) ? MINE : CHAT];
  return (
    <nav
      aria-label="เมนูด้านล่าง"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-[var(--header-bg)] pt-2 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "max(8px, env(safe-area-inset-bottom))" }}
    >
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        if (!item.icon) {
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              data-tour="sell"
              aria-current={active ? "page" : undefined}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-inverse text-on-inverse"
            >
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </Link>
          );
        }
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-12 min-w-14 flex-col items-center justify-center gap-1 text-xs ${active ? "font-semibold text-fg" : "text-fg-muted"}`}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
              {item.icon}
            </svg>
            {item.label}
            {item.href === "/orders" && notes.orders && <NotifyDot label="มีคำสั่งซื้อรอคุณดำเนินการ" className="top-0 right-3" />}
            {item.href === "/chat" && notes.chat && <NotifyDot label="มีข้อความใหม่" className="top-0 right-3" />}
          </Link>
        );
      })}
    </nav>
  );
}
