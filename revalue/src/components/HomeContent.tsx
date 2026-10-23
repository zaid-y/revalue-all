"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMotionPrefs } from "@/lib/useMotionPrefs";
import Marketplace from "./Marketplace";
import Tilt from "./Tilt";

// WebGL only runs in the browser; load it after the page so text appears first.
const HeroScene = dynamic(() => import("./three/HeroScene"), {
  ssr: false,
  loading: () => <div className="h-full w-full" />,
});

export default function HomeContent() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const cat = params.get("cat");
  const { reduceMotion, small } = useMotionPrefs();

  return (
    <>
      {!q && (
        <section className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="rise-in flex min-w-0 flex-[1_1_380px] flex-col gap-4 px-1">
            <h1 className="font-display text-[clamp(32px,5vw,60px)] leading-[1.15] font-bold text-white">
              ซื้อขายของมือสอง
              <br />
              <span className="bg-[linear-gradient(90deg,#f3d57a,#e4b028,#fff2c4)] bg-clip-text text-transparent">ด้วยราคาที่ขายได้จริง</span>
            </h1>
            <p className="text-[clamp(16px,1.6vw,19px)] text-[#d5dce6]">
              ทุกประกาศมีป้ายบอกว่าราคาเหมาะสมไหม จ่ายเงินผ่านระบบกักเงิน ผู้ขายได้เงินเมื่อคุณได้ของ
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/sell" className="btn-gold min-h-[52px] px-6 text-lg">
                ลงขายด้วยรูปเดียว →
              </Link>
              <a href="#listings" className="btn-glass min-h-[52px] px-6">
                ดูของใกล้คุณ
              </a>
            </div>
          </div>

          <div className="stage h-[clamp(300px,42vw,500px)] min-w-0 flex-[1_1_360px]">
            <HeroScene still={reduceMotion} compact={small} />
          </div>
        </section>
      )}

      {!q && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-3.5">
          {[
            ["1", "ถ่ายรูป", "ทั้งตู้ในรูปเดียวก็ได้"],
            ["2", "AI ตั้งราคา", "เทียบกับราคาตลาด"],
            ["3", "โพสต์อัตโนมัติ", "กดครั้งเดียว ขึ้นขายทันที"],
            ["4", "ได้เงินปลอดภัย", "ผ่านระบบกักเงิน"],
          ].map(([n, title, text], i) => (
            <Tilt key={n} max={14}>
              <div className="rise-in glass flex h-full items-center gap-3.5 rounded-3xl p-4" style={{ animationDelay: `${120 + i * 70}ms` }}>
                <span className="font-display flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-[linear-gradient(145deg,#f3d57a,#c8901a)] text-xl font-bold text-navy shadow-[0_8px_20px_rgba(228,176,40,0.35),inset_0_1px_0_rgba(255,255,255,0.6)]">
                  {n}
                </span>
                <span>
                  <b className="text-white">{title}</b>
                  <br />
                  <span className="text-sm text-[#d5dce6]">{text}</span>
                </span>
              </div>
            </Tilt>
          ))}
        </div>
      )}

      <div id="listings" className="flex scroll-mt-6 flex-col gap-7">
        <Marketplace q={q} category={cat} />
      </div>
    </>
  );
}
