"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { walletBalance, type BankAccount, type RequestTx, type TopupTx, type TxStatus, type WalletTx, type WithdrawTx } from "./walletRules";

// Coin wallet in the browser: a small store over the wallet API routes (see WALLET.md).
// The pages keep the same function names they used with the old mock store.

type Scope = "mine" | "admin";
type State = { txs: WalletTx[]; ready: boolean; error: string | null; publicKey: string | null };
const EMPTY: State = { txs: [], ready: false, error: null, publicKey: null };
const states: Record<Scope, State> = { mine: EMPTY, admin: EMPTY };
const listeners = new Set<() => void>();
const loading: Partial<Record<Scope, Promise<void>>> = {};

const emit = () => listeners.forEach((l) => l());
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init && { ...init, headers: { "Content-Type": "application/json", ...init.headers } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง");
  return data as T;
}

// Reload a list from the server (after any change, or when a page opens).
export function reload(scope: Scope = "mine") {
  loading[scope] ??= api<{ txs: WalletTx[]; publicKey?: string | null }>(scope === "admin" ? "/api/admin/wallet" : "/api/wallet")
    .then((d) => {
      states[scope] = { txs: d.txs, ready: true, error: null, publicKey: d.publicKey ?? states[scope].publicKey };
    })
    .catch((e: Error) => {
      states[scope] = { ...states[scope], ready: true, error: e.message };
    })
    .finally(() => {
      delete loading[scope];
      emit();
    });
  return loading[scope];
}

function useStore(scope: Scope) {
  const state = useSyncExternalStore(subscribe, () => states[scope], () => EMPTY);
  useEffect(() => {
    reload(scope);
  }, [scope]);
  return state;
}

// The signed-in user's wallet. `all` equals `mine` here; staff pages use useAdminWallet.
export function useWallet() {
  const { txs, ready, error, publicKey } = useStore("mine");
  const balance = useMemo(() => walletBalance(txs), [txs]);
  return { all: txs, mine: txs, balance, ready, error, publicKey };
}

// Every user's requests, for /admin/wallet. `ownerName` is set on other people's rows.
export function useAdminWallet() {
  const { txs, ready, error } = useStore("admin");
  const all = useMemo(() => txs.filter((t): t is RequestTx => t.kind === "topup" || t.kind === "withdraw"), [txs]);
  return { all, ready, error };
}

// PromptPay: creates the charge and returns the real QR. Coins land when it's paid (pollTopup).
export async function topUpPromptPay(baht: number) {
  return api<{ tx: TopupTx; qrUrl: string | null }>("/api/wallet/topup", { method: "POST", body: JSON.stringify({ baht, method: "promptpay" }) });
}

type CardInput = { number: string; name: string; expMonth: number; expYear: number; cvc: string };

// Card: Omise.js turns the card into a one-time token in the browser, so the number never reaches
// our server. 3-D Secure may send the person to their bank (authorizeUri) and back to /wallet/topup.
export async function topUpCard(baht: number, card: CardInput, publicKey: string) {
  const token = await cardToken(card, publicKey);
  const result = await api<{ tx: TopupTx; authorizeUri: string | null }>("/api/wallet/topup", {
    method: "POST",
    body: JSON.stringify({ baht, method: "card", token }),
  });
  reload();
  return result;
}

// Ask the server where a PromptPay/card top-up stands (it checks with Opn).
export async function pollTopup(id: string) {
  const { tx } = await api<{ tx: TopupTx }>(`/api/wallet/topup/${id}`);
  if (tx.status !== "pending") reload();
  return tx;
}

// Bank transfer: coins wait until staff check the slip.
export async function submitSlip(baht: number, slip: string) {
  const { tx } = await api<{ tx: TopupTx }>("/api/wallet/slip", { method: "POST", body: JSON.stringify({ baht, slip }) });
  reload();
  return tx;
}

// Coins are held as soon as the request is accepted, so they can't be spent twice.
export async function requestWithdraw(coins: number, account: BankAccount) {
  const { tx } = await api<{ tx: WithdrawTx }>("/api/wallet/withdraw", { method: "POST", body: JSON.stringify({ coins, account }) });
  reload();
  return tx;
}

// Staff decision on a pending request.
export async function decide(id: string, status: Exclude<TxStatus, "pending">, reason?: string) {
  await api(`/api/admin/wallet/${id}`, { method: "POST", body: JSON.stringify({ decision: status, reason }) });
  await reload("admin");
}

// The most recent bank account used, to fill the withdrawal form.
export function lastAccount(txs: WalletTx[]): BankAccount | null {
  const wd = txs.find((t): t is WithdrawTx => t.kind === "withdraw");
  return wd?.account ?? null;
}

type OmiseJs = {
  setPublicKey: (key: string) => void;
  createToken: (type: "card", card: Record<string, string | number>, cb: (status: number, res: { id?: string; message?: string }) => void) => void;
};

let omiseLoad: Promise<OmiseJs> | null = null;
function loadOmise(): Promise<OmiseJs> {
  omiseLoad ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.omise.co/omise.js";
    s.onload = () => resolve((window as unknown as { Omise: OmiseJs }).Omise);
    s.onerror = () => {
      omiseLoad = null;
      reject(new Error("โหลดระบบบัตรไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่"));
    };
    document.head.appendChild(s);
  });
  return omiseLoad;
}

async function cardToken(card: CardInput, publicKey: string): Promise<string> {
  const omise = await loadOmise();
  omise.setPublicKey(publicKey);
  return new Promise((resolve, reject) =>
    omise.createToken(
      "card",
      { name: card.name, number: card.number, expiration_month: card.expMonth, expiration_year: card.expYear, security_code: card.cvc },
      (status, res) => (status === 200 && res.id ? resolve(res.id) : reject(new Error(res.message ? `บัตรใช้ไม่ได้: ${res.message}` : "ตรวจข้อมูลบัตรอีกครั้ง"))),
    ),
  );
}
