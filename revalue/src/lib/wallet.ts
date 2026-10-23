"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  coinsForBaht,
  walletBalance,
  withdrawQuote,
  checkWithdraw,
  type BankAccount,
  type TopupTx,
  type TxStatus,
  type WalletTx,
  type WithdrawTx,
} from "./walletRules";

// Mock coin wallet for the front end. Everything lives in this browser's localStorage until the
// backend (see WALLET.md) replaces these functions with API calls. No real money moves.
const KEY = "revalue-wallet-demo-v1";

// A clearly fake slip picture for the sample request below.
const SAMPLE_SLIP =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="560" viewBox="0 0 360 560"><rect width="360" height="560" rx="24" fill="#fffdf8"/><rect x="24" y="24" width="312" height="72" rx="16" fill="#00703f"/><text x="180" y="70" font-family="sans-serif" font-size="24" fill="#fff" text-anchor="middle">โอนเงินสำเร็จ</text><text x="180" y="160" font-family="sans-serif" font-size="18" fill="#625a4f" text-anchor="middle">สลิปตัวอย่าง (ไม่ใช่ของจริง)</text><text x="180" y="240" font-family="sans-serif" font-size="44" font-weight="700" fill="#111" text-anchor="middle">500.00</text><text x="180" y="276" font-family="sans-serif" font-size="18" fill="#625a4f" text-anchor="middle">บาท</text><line x1="40" y1="320" x2="320" y2="320" stroke="#e0d7c8" stroke-width="2"/><text x="40" y="364" font-family="sans-serif" font-size="16" fill="#625a4f">จาก ณัฐพล ส.</text><text x="40" y="396" font-family="sans-serif" font-size="16" fill="#625a4f">ไปยัง ReValue (บัญชีตัวอย่าง)</text><text x="40" y="428" font-family="sans-serif" font-size="16" fill="#625a4f">23 ต.ค. 69 · 10:42 น.</text></svg>`,
  );

// Other people's requests, so the staff page has something to review on a first visit.
const SAMPLES: WalletTx[] = [
  {
    id: "sample-slip-1",
    ref: "TP-S1A9C2",
    kind: "topup",
    status: "pending",
    coins: 500,
    baht: 500,
    method: "slip",
    slip: SAMPLE_SLIP,
    createdAt: "2026-10-23T03:42:00Z",
    ownerName: "ณัฐพล ส. (ตัวอย่าง)",
  },
  {
    id: "sample-wd-1",
    ref: "WD-P7K3M1",
    kind: "withdraw",
    status: "pending",
    coins: 1200,
    fee: 10,
    baht: 1190,
    account: { bank: "KBANK", accountNumber: "0123456789", accountName: "พิมพ์ชนก รักษ์ดี" },
    createdAt: "2026-10-23T02:15:00Z",
    ownerName: "พิมพ์ชนก ร. (ตัวอย่าง)",
  },
  {
    id: "sample-wd-2",
    ref: "WD-T2B8Q5",
    kind: "withdraw",
    status: "pending",
    coins: 350,
    fee: 10,
    baht: 340,
    account: { bank: "SCB", accountNumber: "4071234567", accountName: "ธีรวัฒน์ กล้าหาญ" },
    createdAt: "2026-10-22T13:05:00Z",
    ownerName: "ธีรวัฒน์ ก. (ตัวอย่าง)",
  },
  {
    id: "sample-wd-3",
    ref: "WD-N4R6Z8",
    kind: "withdraw",
    status: "approved",
    coins: 800,
    fee: 10,
    baht: 790,
    account: { bank: "KTB", accountNumber: "9870012345", accountName: "ณัฐพล สุขใจ" },
    createdAt: "2026-10-21T08:30:00Z",
    decidedAt: "2026-10-21T11:02:00Z",
    ownerName: "ณัฐพล ส. (ตัวอย่าง)",
  },
  {
    id: "sample-slip-2",
    ref: "TP-H5D1W7",
    kind: "topup",
    status: "rejected",
    coins: 1000,
    baht: 1000,
    method: "slip",
    slip: SAMPLE_SLIP,
    createdAt: "2026-10-20T15:20:00Z",
    decidedAt: "2026-10-20T16:45:00Z",
    reason: "ยอดในสลิปไม่ตรงกับยอดที่แจ้ง",
    ownerName: "ธีรวัฒน์ ก. (ตัวอย่าง)",
  },
];

type State = { txs: WalletTx[] };
const SERVER: State = { txs: [] };
let state: State | null = null;
const listeners = new Set<() => void>();

function read(): State {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(parsed?.txs)) return { txs: parsed.txs };
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return { txs: SAMPLES };
}

const snapshot = () => (state ??= read());
const emit = () => listeners.forEach((l) => l());

// Another tab changed the wallet (e.g. staff approved a request): pick it up here too.
function onStorage(e: StorageEvent) {
  if (e.key !== KEY) return;
  state = read();
  emit();
}

function subscribe(cb: () => void) {
  if (!listeners.size) window.addEventListener("storage", onStorage);
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

function save(txs: WalletTx[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ txs }));
  } catch {
    throw new Error("พื้นที่เก็บข้อมูลจำลองในเบราว์เซอร์เต็ม ลองใช้รูปสลิปที่เล็กลง หรือกด “ล้างข้อมูลจำลอง” ในหน้ากระเป๋า");
  }
  state = { txs };
  emit();
}

const noop = () => () => {};

export function useWallet() {
  const { txs } = useSyncExternalStore(subscribe, snapshot, () => SERVER);
  // False during the server render and hydration, so pages can hold a blank space instead of "empty".
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const mine = useMemo(() => txs.filter((t) => !t.ownerName), [txs]);
  return { all: txs, mine, balance: walletBalance(mine), ready };
}

function newTx(prefix: "TP" | "WD") {
  const id = crypto.randomUUID();
  return { id, ref: `${prefix}-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`, createdAt: new Date().toISOString() };
}

// PromptPay and card: the simulated payment succeeds at once, so coins land straight away.
export function topUpInstant(baht: number, method: "promptpay" | "card", cardLast4?: string): TopupTx {
  const tx: TopupTx = {
    ...newTx("TP"),
    kind: "topup",
    status: "approved",
    coins: coinsForBaht(baht),
    baht,
    method,
    cardLast4,
    decidedAt: new Date().toISOString(),
  };
  save([tx, ...snapshot().txs]);
  return tx;
}

// Bank transfer: coins wait until staff check the slip.
export function submitSlip(baht: number, slip: string): TopupTx {
  const tx: TopupTx = { ...newTx("TP"), kind: "topup", status: "pending", coins: coinsForBaht(baht), baht, method: "slip", slip };
  save([tx, ...snapshot().txs]);
  return tx;
}

// Coins are held as soon as the request is made, so they can't be spent twice.
export function requestWithdraw(coins: number, account: BankAccount): WithdrawTx {
  const txs = snapshot().txs;
  const error = checkWithdraw(coins, walletBalance(txs.filter((t) => !t.ownerName)).available);
  if (error) throw new Error(error);
  const q = withdrawQuote(coins);
  const tx: WithdrawTx = { ...newTx("WD"), kind: "withdraw", status: "pending", coins, fee: q.fee, baht: q.baht, account };
  save([tx, ...txs]);
  return tx;
}

// Staff decision on a pending request. Approving a top-up credits the coins; rejecting a
// withdrawal gives them back (both follow from walletBalance).
export function decide(id: string, status: Exclude<TxStatus, "pending">, reason?: string) {
  const txs = snapshot().txs;
  const tx = txs.find((t) => t.id === id);
  if (!tx || tx.status !== "pending") throw new Error("คำขอนี้ถูกตัดสินไปแล้ว");
  save(txs.map((t) => (t.id === id ? { ...t, status, reason, decidedAt: new Date().toISOString() } : t)));
}

export function resetDemo() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the in-memory copy still resets below.
  }
  state = { txs: SAMPLES };
  emit();
}

// The most recent bank account used, to fill the withdrawal form.
export function lastAccount(txs: WalletTx[]): BankAccount | null {
  const wd = txs.find((t): t is WithdrawTx => t.kind === "withdraw");
  return wd?.account ?? null;
}
