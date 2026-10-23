"use client";

import { useSearchParams } from "next/navigation";
import Hero from "./Hero";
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
      {!q && <Hero />}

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
