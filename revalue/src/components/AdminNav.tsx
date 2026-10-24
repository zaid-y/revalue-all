"use client";

import Link from "next/link";
import { useStaff } from "@/lib/data";

// Staff pages in four groups, so the top row stays short; the open group's pages show as a second row.
const GROUPS: { label: string; head?: boolean; pages: { href: string; label: string }[] }[] = [
  { label: "งานที่ต้องทำ", pages: [{ href: "/admin", label: "งานที่ต้องทำ" }] },
  {
    label: "เงิน",
    pages: [
      { href: "/admin/wallet", label: "เติม-ถอนคอยน์" },
      { href: "/admin/disputes", label: "เคสข้อพิพาท" },
    ],
  },
  {
    label: "สินค้าและผู้ขาย",
    pages: [
      { href: "/admin/products", label: "สินค้าทั้งหมด" },
      { href: "/admin/verify", label: "ยืนยันตัวตน" },
      { href: "/admin/support", label: "ทีมซัพพอร์ต" },
    ],
  },
  // Head admins only: hidden from everyone else below.
  { label: "ลูกค้า", head: true, pages: [{ href: "/admin/customers", label: "ลูกค้า" }] },
  {
    label: "ผู้ช่วย AI",
    pages: [
      { href: "/admin/ai", label: "คุยกับหัวหน้า AI" },
      { href: "/admin/ai/manage", label: "ตั้งค่า AI" },
    ],
  },
];

// Tabs between the staff pages; `current` is the page being shown.
export default function AdminNav({ current }: { current: string }) {
  const { head } = useStaff();
  const groups = GROUPS.filter((g) => !g.head || head);
  const open = GROUPS.find((g) => g.pages.some((p) => p.href === current));
  return (
    <nav aria-label="หน้าผู้ดูแล" className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {groups.map((g) =>
          g === open ? (
            <span key={g.label} aria-current={g.pages.length === 1 ? "page" : "true"} className="btn-solid min-h-11 px-5">
              {g.label}
            </span>
          ) : (
            <Link key={g.label} href={g.pages[0].href} className="btn-outline min-h-11 px-5">
              {g.label}
            </Link>
          ),
        )}
      </div>
      {open && open.pages.length > 1 && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line">
          {open.pages.map((p) =>
            p.href === current ? (
              <span key={p.href} aria-current="page" className="-mb-px inline-flex min-h-11 items-center border-b-2 border-fg font-semibold">
                {p.label}
              </span>
            ) : (
              <Link key={p.href} href={p.href} className="inline-flex min-h-11 items-center text-fg-muted hover:text-fg">
                {p.label}
              </Link>
            ),
          )}
        </div>
      )}
    </nav>
  );
}
