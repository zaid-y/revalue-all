"use client";

import { useId, useRef, useState } from "react";
import { toResizedDataUrl } from "@/lib/image";
import { getSupabase } from "@/lib/supabase/client";

export const when = (iso: string) => new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
export const day = (iso: string) => new Date(iso).toLocaleDateString("th-TH", { dateStyle: "medium" });

// Five stars, filled to the rating. Read by screen readers as "4.5 จาก 5 ดาว".
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span role="img" aria-label={`${value} จาก 5 ดาว`} className="inline-flex items-center gap-1 text-accent">
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        const id = `s${i}-${Math.round(fill * 100)}`;
        return (
          <svg key={i} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
            <defs>
              <linearGradient id={id}>
                <stop offset={`${fill * 100}%`} stopColor="currentColor" />
                <stop offset={`${fill * 100}%`} stopColor="var(--line-strong)" />
              </linearGradient>
            </defs>
            <path fill={`url(#${id})`} d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z" />
          </svg>
        );
      })}
    </span>
  );
}

// Pick 1–5 stars: a radio group, so it works with the keyboard (arrow keys) and screen readers.
export function StarInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-semibold">{label}</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg">
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
            <span className="sr-only">{n} ดาว</span>
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" className={n <= value ? "text-accent" : "text-line-strong"}>
              <path fill="currentColor" d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z" />
            </svg>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function VerifiedBadge({ verified, className = "" }: { verified: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-semibold ${verified ? "tone-fair" : "tone-neutral"} ${className}`}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {verified ? (
          <>
            <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" />
            <path d="M8.5 12l2.5 2.5 4.5-5" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16v.5" />
          </>
        )}
      </svg>
      {verified ? "ยืนยันตัวตนแล้ว" : "ยังไม่ยืนยันตัวตน"}
    </span>
  );
}

export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  const letter = name.replace(/[[\]()]/g, "").trim().charAt(0) || "ร";
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size / 2.4 }}
      className="flex flex-none items-center justify-center rounded-full bg-inverse font-semibold text-on-inverse"
    >
      {letter}
    </span>
  );
}

// Choose or take a photo; it is shrunk before use so it fits in browser storage.
export function PhotoPicker({
  label,
  hint,
  value,
  onChange,
  error,
  capture,
}: {
  label: string;
  hint?: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  error?: string;
  capture?: "user" | "environment";
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = problem ?? error;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/*"
        capture={capture}
        className="sr-only"
        aria-invalid={Boolean(shown)}
        aria-describedby={[hint && `${id}-hint`, shown && `${id}-err`].filter(Boolean).join(" ") || undefined}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setProblem(null);
          if (!file.type.startsWith("image/")) return setProblem("เลือกไฟล์รูปภาพเท่านั้น");
          if (file.size > 10 * 1024 * 1024) return setProblem("รูปใหญ่เกิน 10 MB");
          setBusy(true);
          try {
            onChange(await toResizedDataUrl(file, 900));
          } catch {
            setProblem("เปิดรูปนี้ไม่ได้ ลองรูปอื่น");
          } finally {
            setBusy(false);
          }
        }}
      />
      {value ? (
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={`${label} ที่เลือกไว้`} className="h-32 w-32 rounded-xl border border-line object-cover" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-outline min-h-11 px-4 text-sm" onClick={() => input.current?.click()}>
              เปลี่ยนรูป
            </button>
            <button type="button" className="btn-outline min-h-11 px-4 text-sm" onClick={() => onChange(null)}>
              ลบรูป
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={`flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-[var(--field-bg)] p-6 text-center ${
            shown ? "border-tone-warn" : "border-line-strong"
          }`}
        >
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7h3l2-3h6l2 3h3v12H4z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <span className="font-semibold">{busy ? "กำลังเตรียมรูป…" : "ถ่ายรูป หรือเลือกรูป"}</span>
        </button>
      )}
      {shown && (
        <p id={`${id}-err`} className="tone-warn text-sm font-medium">
          {shown}
        </p>
      )}
    </div>
  );
}

// Said once per page: what is real and what is demo data in this browser.
// The red "something new" dot, pinned to the top-right corner of a relative parent.
// `label` is read by screen readers, since the dot itself is only colour.
export function NotifyDot({ label, className = "-top-0.5 -right-0.5" }: { label: string; className?: string }) {
  return (
    <span className={`absolute h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-[var(--header-bg)] ${className}`}>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function MockNote({ children }: { children?: React.ReactNode }) {
  // Connected: chat, reviews and identity checks are real; only support tickets are still local.
  if (getSupabase())
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-line-strong p-6 text-sm">
        <p className="font-semibold">ระยะทดสอบ</p>
        <p className="text-fg-muted">เรื่องที่แจ้งทีมซัพพอร์ตยังเก็บในเบราว์เซอร์นี้เท่านั้น ส่วนแชต รีวิว และการยืนยันตัวตนบันทึกในระบบจริงแล้ว</p>
      </div>
    );
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line-strong p-6 text-sm">
      <p className="font-semibold">ระยะทดสอบ</p>
      <p className="text-fg-muted">
        แชต รีวิว การยืนยันตัวตน และเรื่องที่แจ้งทีมซัพพอร์ต ยังเก็บในเบราว์เซอร์นี้เท่านั้น อีกฝ่ายยังไม่เห็นจนกว่าระบบหลังบ้านจะเชื่อมต่อ ข้อมูลที่ขึ้นว่า “ตัวอย่าง” ไม่ใช่ข้อมูลจริง
      </p>
      {children}
    </div>
  );
}
