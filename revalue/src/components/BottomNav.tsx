"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "หน้าแรก", icon: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /> },
  { href: "/saved", label: "ที่บันทึก", icon: <path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" /> },
  { href: "/sell", label: "ลงขาย", icon: null },
  { href: "/orders", label: "คำสั่งซื้อ", icon: <><path d="M3 7l9-4 9 4v10l-9 4-9-4z" /><path d="M3 7l9 4 9-4M12 11v10" /></> },
  { href: "/my-listings", label: "ของฉัน", icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></> },
];

// Phone-only tab bar: thumbs reach the bottom of the screen, not a header that wraps into three rows.
export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="เมนูด้านล่าง"
      className="glass-strong fixed inset-x-3 bottom-3 z-40 flex h-[68px] items-center justify-around rounded-[34px] bg-[#0e2a3a]/70 md:hidden"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      {ITEMS.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        if (!item.icon) {
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className="flex h-14 w-14 -translate-y-2 items-center justify-center rounded-full bg-gold shadow-[0_8px_20px_rgba(228,176,40,0.45),inset_0_1px_0_rgba(255,255,255,0.5)]"
            >
              <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0b1849" strokeWidth="2.6" strokeLinecap="round">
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
            className={`flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? "text-[#f3c64a]" : "text-muted"}`}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {item.icon}
            </svg>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
