"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import {
  bankName,
  COIN,
  formatCoins,
  maskAccount,
  METHOD_LABEL,
  SLIP_REVIEW,
  TOPUP,
  WITHDRAW,
  formatMoney,
  type WalletTx,
} from "@/lib/walletRules";

export const when = (iso: string) => new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });

const TONE = { pending: "tone-high", approved: "tone-fair", rejected: "tone-warn" } as const;

export function statusText(tx: WalletTx) {
  if (tx.kind === "adjust") return "สำเร็จ";
  if (tx.kind === "purchase") return tx.status === "rejected" ? `คืน${COIN}แล้ว` : "ชำระแล้ว";
  if (tx.kind === "topup" && tx.method !== "slip") return { pending: "รอชำระเงิน", approved: "สำเร็จ", rejected: "ชำระไม่สำเร็จ" }[tx.status];
  if (tx.kind === "topup") return { pending: "รอตรวจสลิป", approved: "สำเร็จ", rejected: "สลิปไม่ผ่าน" }[tx.status];
  return { pending: "รออนุมัติ", approved: "โอนแล้ว", rejected: `ปฏิเสธ · คืน${COIN}แล้ว` }[tx.status];
}

// Status as words plus a shape, so it never relies on colour alone.
export function StatusLabel({ tx }: { tx: WalletTx }) {
  return (
    <span className={`${TONE[tx.status]} inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap`}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {tx.status === "approved" && <path d="M5 12.5l4.5 4.5L19 7" />}
        {tx.status === "pending" && (
          <>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </>
        )}
        {tx.status === "rejected" && <path d="M7 7l10 10M17 7L7 17" />}
      </svg>
      {statusText(tx)}
    </span>
  );
}

// Shiny gold coin with the balance stamped on its face. Decorative: the number is also
// written out in text next to it for screen readers.
export function GoldCoin({ value, size = 152 }: { value: string; size?: number }) {
  // Shrink the number as it gets longer, so it always fits inside the face.
  const scale = value.length <= 2 ? 0.42 : value.length <= 3 ? 0.36 : value.length <= 5 ? 0.27 : value.length <= 7 ? 0.21 : 0.16;
  return (
    <span aria-hidden="true" className="relative inline-block flex-none" style={{ width: size + 16, height: size + 12 }}>
      <span className="gold-coin absolute top-0 left-0" style={{ width: size, height: size }}>
        <span className="gold-coin-face">
          <span className="gold-coin-value" style={{ fontSize: size * scale }}>
            {value}
          </span>
        </span>
      </span>
      <span className="gold-coin-spark" style={{ top: "4%", right: "6%" }} />
      <span className="gold-coin-spark" style={{ bottom: "14%", left: "-2%", animationDelay: "-0.8s", width: 10, height: 10 }} />
      <span className="gold-coin-spark" style={{ top: "40%", right: "-4%", animationDelay: "-1.6s", width: 8, height: 8 }} />
    </span>
  );
}

export function CoinIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </svg>
  );
}

export function txTitle(tx: WalletTx) {
  if (tx.kind === "purchase") return `ซื้อสินค้า · ${tx.reason}`;
  if (tx.kind === "adjust") return `${tx.coins > 0 ? "ทีมงานเพิ่ม" : "ทีมงานปรับลด"}${COIN} · ${tx.reason}`;
  if (tx.kind === "topup") return `เติม${COIN} · ${METHOD_LABEL[tx.method]}${tx.cardLast4 ? ` •••• ${tx.cardLast4}` : ""}`;
  return `ถอนเงิน · ${bankName(tx.account.bank)} ${maskAccount(tx.account.accountNumber)}`;
}

// One line of history: what, when, how much, where it stands.
export function TxRow({ tx }: { tx: WalletTx }) {
  const incoming = tx.kind === "topup" || (tx.kind === "adjust" && tx.coins > 0);
  return (
    <li className="flex items-start gap-4 border-b border-line py-4 last:border-b-0">
      <span
        aria-hidden="true"
        className={`flex h-10 w-10 flex-none items-center justify-center rounded-full ${incoming ? "bg-surface text-fg" : "bg-inverse text-on-inverse"}`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {incoming ? <path d="M12 5v14M6 13l6 6 6-6" /> : <path d="M12 19V5M6 11l6-6 6 6" />}
        </svg>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold break-words">{txTitle(tx)}</span>
        <span className="text-sm text-fg-muted">
          {when(tx.createdAt)} · {tx.ref}
        </span>
        {tx.kind === "withdraw" && tx.status !== "rejected" && (
          <span className="text-sm text-fg-muted">
            ได้รับ ฿{formatMoney(tx.baht)} (หักค่าธรรมเนียม {formatCoins(tx.fee)} {COIN})
          </span>
        )}
        {(tx.kind === "topup" || tx.kind === "withdraw") && tx.status === "rejected" && tx.reason && <span className="tone-warn text-sm">เหตุผล: {tx.reason}</span>}
      </div>
      <div className="flex flex-none flex-col items-end gap-1 text-right">
        <span className={`text-lg font-semibold tabular-nums ${tx.status === "rejected" ? "text-fg-muted line-through" : ""}`}>
          {incoming ? "+" : "−"}
          {formatCoins(Math.abs(tx.coins))}
        </span>
        <StatusLabel tx={tx} />
      </div>
    </li>
  );
}

// Numbered steps, same look as the sell page.
export function Steps({ labels, current }: { labels: string[]; current: number }) {
  return (
    <ol aria-label="ขั้นตอน" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "todo";
        return (
          <li key={label} aria-current={state === "current" ? "step" : undefined} className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                state === "todo" ? "border border-line-strong text-fg-muted" : "bg-inverse text-on-inverse"
              }`}
            >
              {state === "done" ? "✓" : n}
            </span>
            <span className={state === "todo" ? "text-fg-muted" : "font-medium"}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

// Heading that takes focus when a step appears (not on first page load), so keyboard and
// screen-reader users land on the new step instead of a button that disappeared.
export function StepHeading({ children, focus = true }: { children: React.ReactNode; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return (
    <h2 ref={ref} tabIndex={-1} className="type-h2 outline-none">
      {children}
    </h2>
  );
}

export function TestModeNote({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line-strong p-6 text-sm">
      <p className="font-semibold">โหมดทดลอง · ยังไม่มีเงินจริง</p>
      <p className="text-fg-muted">
        ใช้ Opn โหมดทดสอบ ไม่มีการตัดเงินจริง ก่อนเปิดใช้เงินจริงต้องได้รับอนุญาตจากธนาคารแห่งประเทศไทย และให้ผู้ใช้ยืนยันตัวตน (KYC)
      </p>
      {children}
    </div>
  );
}

export function WalletRules() {
  return (
    <section aria-labelledby="wallet-rules" className="flex flex-col gap-4 rounded-2xl bg-surface p-6">
      <h2 id="wallet-rules" className="type-h3">
        เงื่อนไข{COIN}
      </h2>
      <ul className="list-disc space-y-1 pl-6 text-sm">
        <li>1 บาท = 1 {COIN}</li>
        <li>
          เติมครั้งละ ฿{formatMoney(TOPUP.minBaht)}–฿{formatMoney(TOPUP.maxBaht)}
        </li>
        <li>PromptPay และบัตร: {COIN}เข้าทันที</li>
        <li>แนบสลิป: ตรวจ{SLIP_REVIEW}</li>
        <li>
          ถอนขั้นต่ำ {formatCoins(WITHDRAW.minCoins)} {COIN} ค่าธรรมเนียม {formatCoins(WITHDRAW.feeCoins)} {COIN}ต่อครั้ง
        </li>
        <li>เงินเข้าบัญชี {WITHDRAW.payoutDays} หลังอนุมัติ</li>
        <li>ถอนเข้าบัญชีที่ชื่อตรงกับเจ้าของบัญชี ReValue เท่านั้น</li>
      </ul>
      <Link href="/terms" className="inline-flex min-h-6 items-center text-sm underline underline-offset-2">
        อ่านข้อตกลงการใช้งาน
      </Link>
    </section>
  );
}

// Label, hint and error wired to the input for screen readers.
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: (ids: { id: string; describedBy?: string }) => React.ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({ id, describedBy })}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="tone-warn text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// After a failed submit, put the cursor on the first field with an error (once React has marked it).
export function focusFirstInvalid(form: HTMLElement) {
  setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
}
