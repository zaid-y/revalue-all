import Link from "next/link";
import type { Kyc } from "@/lib/community";

const ShieldIcon = () => (
  <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

// What to tell a seller who hasn't been verified yet, by where their request stands.
function statusText(request: Kyc | null) {
  if (request?.status === "pending") return { text: "ส่งเอกสารแล้ว ทีมงานกำลังตรวจ ภายใน 1 วันทำการ เมื่อผ่านแล้วจะลงขายได้ทันที", cta: null };
  if (request?.status === "rejected") return { text: `ยืนยันตัวตนไม่ผ่าน: ${request.reason ?? "เอกสารไม่ชัด"} ส่งเอกสารใหม่ได้เลย`, cta: "ส่งเอกสารใหม่" };
  return { text: "ยืนยันตัวตนด้วยบัตรประชาชนครั้งเดียว ใช้เวลาไม่เกิน 2 นาที แล้วลงขายและเปิดหน้าร้านได้", cta: "ยืนยันตัวตน" };
}

// Shown on /sell instead of the form until the seller is verified.
export function SellGate({ request }: { request: Kyc | null }) {
  const s = statusText(request);
  return (
    <main className="page-width flex min-h-[60vh] items-center justify-center py-16">
      <div className="flex max-w-[560px] flex-col items-center gap-4 rounded-3xl border border-line bg-surface p-8 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-page text-fg">
          <ShieldIcon />
        </span>
        <h1 className="type-h1">ยืนยันตัวตนก่อนลงขาย</h1>
        <p className={request?.status === "rejected" ? "tone-warn font-semibold" : "text-fg-muted"}>{s.text}</p>
        <ul className="flex flex-col gap-1 text-left text-sm text-fg-muted">
          <li>· ผู้ซื้อมั่นใจว่าคุยกับคนจริง</li>
          <li>· ได้หน้าร้านของตัวเอง พร้อมป้าย “ยืนยันตัวตนแล้ว”</li>
          <li>· รับเงินจากการขายเข้าบัญชีของคุณได้</li>
        </ul>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {s.cta && (
            <Link href="/seller/verify" className="btn-solid">
              {s.cta}
            </Link>
          )}
          <Link href="/seller" className="btn-outline">
            ไปที่ร้านของฉัน
          </Link>
        </div>
      </div>
    </main>
  );
}

// Shown on /shop/[id] when the seller hasn't been verified: no shop until then.
export function ShopClosed({ isOwner, request }: { isOwner: boolean; request: Kyc | null }) {
  const s = statusText(request);
  return (
    <main className="page-width flex min-h-[60vh] items-center justify-center py-16">
      <div className="flex max-w-[560px] flex-col items-center gap-4 rounded-3xl border border-line bg-surface p-8 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-page text-fg">
          <ShieldIcon />
        </span>
        <h1 className="type-h1">ร้านนี้ยังไม่เปิด</h1>
        {isOwner ? (
          <>
            <p className={request?.status === "rejected" ? "tone-warn font-semibold" : "text-fg-muted"}>{s.text}</p>
            {s.cta && (
              <Link href="/seller/verify" className="btn-solid">
                {s.cta}
              </Link>
            )}
          </>
        ) : (
          <>
            <p className="text-fg-muted">ผู้ขายรายนี้ยังไม่ได้ยืนยันตัวตน หน้าร้านจะเปิดเมื่อยืนยันแล้ว</p>
            <Link href="/#listings" className="btn-solid">
              ไปเลือกของร้านอื่น
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
