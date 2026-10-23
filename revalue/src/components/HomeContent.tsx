"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Marketplace from "./Marketplace";

const STEPS = [
  ["01", "ถ่ายรูป", "ทั้งตู้ในรูปเดียวก็ได้"],
  ["02", "AI ตั้งราคา", "เทียบกับราคาตลาด"],
  ["03", "โพสต์อัตโนมัติ", "กดครั้งเดียว ขึ้นขายทันที"],
  ["04", "ได้เงินปลอดภัย", "ผ่านระบบกักเงิน"],
];

export default function HomeContent() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const cat = params.get("cat");
  const group = params.get("group");
  const sort = params.get("sort");

  return (
    <>
      {!q && (
        <section aria-labelledby="hero-title" className="bg-[#111] text-white">
          <div className="page-width flex min-h-[clamp(400px,46vw,580px)] flex-col items-center justify-center gap-5 py-16 text-center">
            <p className="text-sm font-medium text-white/70">ตลาดของมือสองสำหรับนักศึกษา</p>
            <h1 id="hero-title" className="font-display text-[clamp(38px,7vw,88px)] leading-[1.2] font-black tracking-[-0.02em]">
              ซื้อขายของมือสอง
              <br />
              ด้วยราคาที่ขายได้จริง
            </h1>
            <p className="max-w-[560px] text-[clamp(15px,1.4vw,18px)] text-white/80">
              ทุกประกาศมีป้ายบอกว่าราคาเหมาะสมไหม จ่ายเงินผ่านระบบกักเงิน ผู้ขายได้เงินเมื่อคุณได้ของ
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link href="/sell" className="btn-solid bg-white text-[#111]">
                ลงขายด้วยรูปเดียว
              </Link>
              <a href="#listings" className="btn-outline border-white/60 text-white hover:border-white">
                ดูของใกล้คุณ
              </a>
            </div>
          </div>
        </section>
      )}

      {!q && (
        <section id="how-it-works" aria-labelledby="steps-title" className="page-width scroll-mt-4 pt-14">
          <h2 id="steps-title" className="text-2xl font-semibold">
            ขายง่ายใน 4 ขั้น
          </h2>
          <ol className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4">
            {STEPS.map(([n, title, text]) => (
              <li key={n} className="border-t-2 border-fg pt-4">
                <span className="text-sm font-medium text-fg-muted">{n}</span>
                <p className="mt-1 text-lg font-semibold">{title}</p>
                <p className="text-[15px] text-fg-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div id="listings" className={`page-width scroll-mt-4 ${q ? "pt-8" : "pt-16"}`}>
        <Marketplace q={q} category={cat} group={group} sort={sort} />
      </div>
    </>
  );
}
