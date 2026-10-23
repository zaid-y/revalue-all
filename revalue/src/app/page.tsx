import { Suspense } from "react";
import HomeContent from "@/components/HomeContent";

export default function Home() {
  return (
    <main className="relative mx-auto flex max-w-[1200px] flex-col gap-7 px-[clamp(12px,3vw,32px)] pt-7 pb-14">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <HomeContent />
      </Suspense>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-3.5">
        {[
          ["จ่ายในระบบเท่านั้น", "เงินถูกกักไว้จนคุณได้ของ"],
          ["ราคาเทียบตลาดทุกประกาศ", "รู้ทันทีว่าแพงหรือถูกผิดปกติ"],
          ["ผู้ขายยืนยันตัวตน", "e-KYC และอีเมลมหาวิทยาลัย"],
        ].map(([title, text]) => (
          <div key={title} className="glass flex items-start gap-3 rounded-3xl p-4.5">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f3c64a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 flex-none">
              <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
            </svg>
            <span>
              <b className="text-white">{title}</b>
              <br />
              <span className="text-[#d5dce6]">{text}</span>
            </span>
          </div>
        ))}
      </section>
    </main>
  );
}
