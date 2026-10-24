"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMotionPrefs } from "@/lib/useMotionPrefs";
import { useWindowPointer } from "./three/pointer";
import HeroSearch from "./HeroSearch";
import { HERO_AI_EVENT } from "./VoiceAssistant";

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

  // While the hero (and its AI search box) is on screen, the floating AI button hides.
  useEffect(() => {
    // After this render's effects, so the assistant (mounted in the layout) is already listening.
    queueMicrotask(() => window.dispatchEvent(new CustomEvent(HERO_AI_EVENT, { detail: onScreen })));
  }, [onScreen]);
  useEffect(() => () => void window.dispatchEvent(new CustomEvent(HERO_AI_EVENT, { detail: false })), []);

  const still = reduceMotion || !onScreen;
  useWindowPointer(!reduceMotion);

  return (
    <section ref={section} aria-labelledby="hero-title" className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <HeroTube still={still} compact={small} />
      </div>

      <div className="page-width flex min-h-[clamp(560px,80vh,860px)] flex-col items-center justify-center gap-4 py-16 text-center md:gap-6 lg:gap-8">
        <h1 id="hero-title" className="font-anton text-[clamp(84px,24vw,360px)] leading-[0.82] uppercase">
          ReValue
        </h1>
        {/* Soft cream glow keeps the tagline readable where it crosses the orange tube's darker shading. */}
        <p className="text-3xl md:text-5xl xl:text-6xl leading-[1.15] font-semibold tracking-[-0.02em] text-balance [text-shadow:0_0_2px_var(--page),0_0_10px_var(--page),0_0_22px_var(--page)]">
          ซื้อขายของมือสอง ด้วยราคาที่ขายได้จริง
        </p>
        {/* Cream tray so the buttons stay clear of the orange tube; above the 3D layer so they can be clicked. */}
        <div className="relative z-20 flex w-full max-w-[560px] flex-col gap-2 rounded-[32px] bg-page/90 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)] backdrop-blur-md">
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/sell" className="btn-solid min-h-14 flex-[1_1_200px] px-8">
              ลงขายด้วยรูปเดียว <span aria-hidden="true">↗</span>
            </Link>
            <a href="#listings" className="btn-outline min-h-14 flex-[1_1_200px] px-8">
              เลือกซื้อของ <span aria-hidden="true">↓</span>
            </a>
          </div>
          <HeroSearch />
        </div>
      </div>

      {/* In front of the word, but clicks go through to the buttons. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
        <HeroObjects still={still} compact={small} />
      </div>
    </section>
  );
}
