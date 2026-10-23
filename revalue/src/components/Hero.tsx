"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMotionPrefs } from "@/lib/useMotionPrefs";
import { useWindowPointer } from "./three/pointer";

// WebGL only runs in the browser; load it after the page so the words appear first.
const HeroTube = dynamic(() => import("./three/HeroTube"), { ssr: false, loading: () => null });
const HeroObjects = dynamic(() => import("./three/HeroObjects"), { ssr: false, loading: () => null });

// Home hero in the PULSE style: a giant word with orange ribbed tubes behind it
// and 3D second-hand items floating in front of it.
export default function Hero() {
  const { reduceMotion, small } = useMotionPrefs();
  const section = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(true);

  // Stop animating while the hero is scrolled out of view.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const still = reduceMotion || !onScreen;
  useWindowPointer(!reduceMotion);

  return (
    <section ref={section} aria-labelledby="hero-title" className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <HeroTube still={still} compact={small} />
      </div>

      <div className="page-width flex min-h-[clamp(560px,80vh,860px)] flex-col items-center justify-center gap-[clamp(16px,2.4vw,30px)] py-14 text-center">
        <h1 id="hero-title" className="font-anton text-[clamp(84px,24vw,360px)] leading-[0.82] uppercase">
          ReValue
        </h1>
        {/* Soft cream glow keeps the tagline readable where it crosses the orange tube's darker shading. */}
        <p className="text-[clamp(26px,4.2vw,60px)] leading-[1.15] font-semibold tracking-[-0.02em] text-balance [text-shadow:0_0_2px_var(--page),0_0_10px_var(--page),0_0_22px_var(--page)]">
          ซื้อขายของมือสอง ด้วยราคาที่ขายได้จริง
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <Link href="/sell" className="btn-outline min-h-14 bg-page px-7 hover:bg-fg hover:text-page">
            ลงขายด้วยรูปเดียว <span aria-hidden="true">↗</span>
          </Link>
          <a href="#listings" className="btn-outline min-h-14 bg-page px-7 hover:bg-fg hover:text-page">
            ดูของใกล้คุณ <span aria-hidden="true">↓</span>
          </a>
        </div>
      </div>

      {/* In front of the word, but clicks go through to the buttons. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
        <HeroObjects still={still} compact={small} />
      </div>
    </section>
  );
}
