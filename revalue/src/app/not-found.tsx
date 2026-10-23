import Link from "next/link";

export const metadata = { title: "ไม่พบหน้านี้" };

// Any URL the app doesn't know, and pages that call notFound().
export default function NotFound() {
  return (
    <main className="page-width flex min-h-[60vh] flex-col items-center justify-center gap-4 py-16 text-center">
      <p aria-hidden="true" className="font-anton text-[clamp(96px,22vw,192px)] leading-none">
        404
      </p>
      <h1 className="text-2xl font-semibold md:text-3xl">ไม่พบหน้านี้</h1>
      <p className="max-w-[480px] text-fg-muted">ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว ลองกลับไปเลือกซื้อของ หรือค้นหาสิ่งที่อยากได้จากช่องค้นหาด้านบน</p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link href="/" className="btn-solid">
          กลับหน้าแรก
        </Link>
        <Link href="/sell" className="btn-outline">
          ลงขายของ
        </Link>
      </div>
    </main>
  );
}
