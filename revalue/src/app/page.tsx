import { Suspense } from "react";
import HomeContent from "@/components/HomeContent";

const TRUST = [
  ["ได้ของก่อนค่อยจ่าย", "นัดรับจ่ายตอนเจอ ส่งพัสดุเงินถูกกักไว้จนคุณได้ของ"],
  ["ราคาเทียบตลาดทุกประกาศ", "รู้ทันทีว่าแพงหรือถูกผิดปกติ"],
  ["ผู้ขายยืนยันตัวตน", "e-KYC และอีเมลมหาวิทยาลัย"],
];

export default function Home() {
  return (
    <main className="pb-16">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <HomeContent />
      </Suspense>

      <section aria-label="ทำไมต้อง ReValue" className="page-width pt-16">
        <ul className="grid gap-x-4 gap-y-6 border-t border-line pt-8 md:grid-cols-3 lg:gap-x-6">
          {TRUST.map(([title, text]) => (
            <li key={title} className="flex items-start gap-4">
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="mt-1 flex-none">
                <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              <span>
                <b className="font-semibold">{title}</b>
                <br />
                <span className="text-fg-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
