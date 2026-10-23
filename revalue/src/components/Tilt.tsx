"use client";

import { useRef } from "react";
import { useMotionPrefs } from "@/lib/useMotionPrefs";

// Tilts its child toward the pointer in 3D, with a moving glare highlight.
// Off for touch screens and for people who turned on "reduce motion".
export default function Tilt({
  children,
  max = 10,
  className = "",
}: {
  children: React.ReactNode;
  max?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { reduceMotion, touch } = useMotionPrefs();
  const enabled = !reduceMotion && !touch;

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !enabled || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateX(${(-y * max).toFixed(2)}deg) rotateY(${(x * max).toFixed(2)}deg) translateZ(0)`;
    el.style.setProperty("--glare-x", `${(x + 0.5) * 100}%`);
    el.style.setProperty("--glare-y", `${(y + 0.5) * 100}%`);
    el.style.setProperty("--glare-o", "1");
  };

  const leave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = "";
    el.style.setProperty("--glare-o", "0");
  };

  return (
    <div className={`tilt-wrap ${className}`}>
      <div ref={ref} className="tilt" onPointerMove={move} onPointerLeave={leave}>
        {children}
        <span aria-hidden="true" className="tilt-glare" />
      </div>
    </div>
  );
}
