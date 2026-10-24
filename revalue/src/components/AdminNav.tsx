import Link from "next/link";

const PAGES = [
  { href: "/admin/ai", label: "หัวหน้า AI" },
  { href: "/admin/ai/manage", label: "จัดการ AI" },
  { href: "/admin/products", label: "สินค้าทั้งหมด" },
  { href: "/admin/disputes", label: "เคสข้อพิพาท" },
  { href: "/admin/wallet", label: "เติม-ถอนคอยน์" },
  { href: "/admin/verify", label: "ยืนยันตัวตน" },
  { href: "/admin/support", label: "ทีมซัพพอร์ต" },
];

// Tabs between the staff pages; `current` is the page being shown.
export default function AdminNav({ current }: { current: string }) {
  return (
    <nav aria-label="หน้าผู้ดูแล" className="flex flex-wrap gap-2">
      {PAGES.map((p) =>
        p.href === current ? (
          <span key={p.href} aria-current="page" className="btn-solid min-h-10 px-4 text-sm">
            {p.label}
          </span>
        ) : (
          <Link key={p.href} href={p.href} className="btn-outline min-h-10 px-4 text-sm">
            {p.label}
          </Link>
        ),
      )}
    </nav>
  );
}
