"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { markTourSeen, tourFor, tourSeen, type TourStep } from "@/lib/tours";

type Rect = { top: number; left: number; width: number; height: number };

// The first visible element marked data-tour="name" (a page can mark a phone and a desktop version).
function findTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Shown once per page, the first time someone opens it: a highlight around one part of the page and a
// card that explains it. "ข้าม" (or Escape) ends it at any step; either way it won't show again.
export default function PageTour() {
  const pathname = usePathname();
  const [tour, setTour] = useState<{ id: string; steps: TourStep[] } | null>(null);
  // The tour waiting behind a small button because the person was already using the page.
  const [hint, setHint] = useState<{ id: string; steps: TourStep[] } | null>(null);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  // A new page: wait for its content to appear, then keep only the steps that have something to point at.
  useEffect(() => {
    queueMicrotask(() => {
      setTour(null);
      setHint(null);
    });
    const t = tourFor(pathname);
    if (!t || tourSeen(t.id)) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    // Someone who already clicked or typed is busy: popping the guide over them would swallow their typing.
    let busy = false;
    const onUse = () => void (busy = true);
    window.addEventListener("pointerdown", onUse, true);
    window.addEventListener("keydown", onUse, true);
    const attempt = () => {
      const steps = t.steps.filter((s) => !s.target || findTarget(s.target));
      // Nothing to point at yet (still loading, or a gate is shown): try a little longer, then give up
      // without marking it seen, so the guide shows once the real page is there.
      if (!steps.some((s) => s.target) && tries++ < 6) return void (timer = setTimeout(attempt, 500));
      if (!steps.some((s) => s.target)) return;
      // Don't cover a menu or dialog the person already opened, or the AI panel (it may have just brought them here).
      if (document.querySelector('[aria-modal="true"], [data-tour-pause]')) return void (timer = setTimeout(attempt, 1000));
      const typing = document.activeElement?.matches("input, textarea, select, [contenteditable]");
      if (busy || typing) return setHint({ id: t.id, steps });
      returnFocus.current = document.activeElement as HTMLElement | null;
      setI(0);
      setTour({ id: t.id, steps });
    };
    timer = setTimeout(attempt, 700);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", onUse, true);
      window.removeEventListener("keydown", onUse, true);
    };
  }, [pathname]);

  const step = tour?.steps[i];

  // Follow the highlighted element while the page scrolls or resizes.
  useEffect(() => {
    if (!step) return;
    const el = step.target ? findTarget(step.target) : null;
    if (!el) return void queueMicrotask(() => setRect(null));
    el.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      });
    };
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [step]);

  useEffect(() => {
    if (step) card.current?.focus();
  }, [step]);

  const end = useCallback(() => {
    if (!tour) return;
    markTourSeen(tour.id);
    setTour(null);
    returnFocus.current?.focus?.();
  }, [tour]);

  // Not marked seen: closing the button only hides it, so the full guide tries again on the next visit.
  if (hint)
    return (
      <div className="fixed bottom-[calc(160px+env(safe-area-inset-bottom))] left-4 z-40 flex items-center rounded-full border border-line bg-page text-sm text-fg shadow-[0_8px_24px_rgba(0,0,0,0.25)] md:bottom-6 md:left-6">
        <button
          type="button"
          className="min-h-11 pr-2 pl-4 font-medium underline-offset-4 hover:underline"
          onClick={() => {
            returnFocus.current = document.activeElement as HTMLElement | null;
            setI(0);
            setTour(hint);
            setHint(null);
          }}
        >
          วิธีใช้หน้านี้
        </button>
        <button type="button" aria-label="ปิด" className="min-h-11 min-w-11 rounded-full hover:text-fg-muted" onClick={() => setHint(null)}>
          ✕
        </button>
      </div>
    );
  if (!tour || !step) return null;
  const last = i === tour.steps.length - 1;

  // Card below the highlight when there's room, else above, else pinned to the bottom of the screen.
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const width = Math.min(380, vw - 32);
  const PAD = 8;
  let pos: React.CSSProperties = { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  if (rect) {
    const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, 16), vw - width - 16);
    if (vh - (rect.top + rect.height) >= 240) pos = { left, top: rect.top + rect.height + PAD + 12 };
    else if (rect.top >= 240) pos = { left, bottom: vh - rect.top + PAD + 12 };
    else pos = { left: "50%", bottom: "max(16px, env(safe-area-inset-bottom))", transform: "translateX(-50%)" };
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return end();
    if (e.key !== "Tab") return;
    // Keep keyboard focus inside the card while the guide is open.
    const items = card.current?.querySelectorAll<HTMLElement>("button");
    if (!items?.length) return;
    const first = items[0];
    const lastItem = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === card.current)) {
      e.preventDefault();
      lastItem.focus();
    } else if (!e.shiftKey && document.activeElement === lastItem) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-[60]" onKeyDown={onKeyDown}>
      {/* Blocks clicks on the page while the guide is open; the dimming comes from the highlight's shadow. */}
      <div aria-hidden="true" className={`absolute inset-0 ${rect ? "" : "bg-black/60"}`} />
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-2xl ring-2 ring-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] transition-all duration-300 motion-reduce:transition-none"
          style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      )}
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        className="absolute flex flex-col gap-4 rounded-2xl border border-line bg-page p-6 text-fg shadow-[0_16px_40px_rgba(0,0,0,0.3)] outline-none"
        style={{ ...pos, width }}
      >
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold text-fg-muted">
            วิธีใช้ · {i + 1} / {tour.steps.length}
          </p>
          <button type="button" onClick={end} className="-mr-2 inline-flex min-h-11 items-center px-2 text-sm font-medium underline underline-offset-4 hover:text-fg-muted">
            ข้าม
          </button>
        </div>
        <div className="flex flex-col gap-2">
          <h2 id="tour-title" className="type-h3">
            {step.title}
          </h2>
          <p id="tour-body" className="text-fg-muted">
            {step.body}
          </p>
          {step.link && (
            // Ends the guide too: someone leaving to read about the site has seen enough of it.
            <Link href={step.link.href} onClick={end} className="btn-outline mt-2 min-h-11 self-start px-4 text-sm">
              {step.link.label}
            </Link>
          )}
        </div>
        {/* Progress dots: which step of how many. */}
        <div aria-hidden="true" className="flex gap-1">
          {tour.steps.map((s, n) => (
            <span key={s.title} className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${n === i ? "w-6 bg-fg" : "w-1.5 bg-line-strong"}`} />
          ))}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {i > 0 && (
            <button type="button" className="btn-outline min-h-11 px-4 text-sm" onClick={() => setI(i - 1)}>
              ย้อนกลับ
            </button>
          )}
          <button type="button" className="btn-solid min-h-11 px-6 text-sm" onClick={() => (last ? end() : setI(i + 1))}>
            {last ? "เริ่มใช้งาน" : "ถัดไป"}
          </button>
        </div>
      </div>
    </div>
  );
}
