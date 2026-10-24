import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getOpn } from "./opn";
import type { WalletTx } from "./walletRules";

// Server side of the coin wallet (see WALLET.md). Rows live in public.wallet_transactions;
// balances come from the rows. Only these routes write, with the service-role client.

export type WalletRow = {
  id: string;
  user_id: string;
  ref: string;
  kind: "topup" | "withdraw" | "adjust" | "purchase";
  status: "pending" | "approved" | "rejected";
  coins: number;
  baht: number | string; // numeric comes back as a string
  fee: number;
  method: "promptpay" | "card" | "slip" | null;
  opn_charge_id: string | null;
  card_last4: string | null;
  slip_path: string | null;
  bank_code: string | null;
  account_number: string | null;
  account_name: string | null;
  opn_transfer_id: string | null;
  reason: string | null;
  decided_at: string | null;
  created_at: string;
};

export const SLIP_BUCKET = "wallet-slips";

export function newRef(prefix: "TP" | "WD" | "PU" | "AD") {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

// The shape the wallet pages already use (walletRules.WalletTx).
export function toTx(row: WalletRow, extra: { ownerName?: string; slip?: string } = {}): WalletTx {
  const base = {
    id: row.id,
    ref: row.ref,
    status: row.status,
    coins: row.coins,
    createdAt: row.created_at,
    decidedAt: row.decided_at ?? undefined,
    reason: row.reason ?? undefined,
    ownerName: extra.ownerName,
  };
  if (row.kind === "purchase") return { ...base, kind: "purchase", reason: row.reason ?? "" };
  if (row.kind === "adjust") return { ...base, kind: "adjust", status: "approved", reason: row.reason ?? "" };
  if (row.kind === "withdraw") {
    return {
      ...base,
      kind: "withdraw",
      fee: row.fee,
      baht: Number(row.baht),
      account: { bank: row.bank_code ?? "", accountNumber: row.account_number ?? "", accountName: row.account_name ?? "" },
    };
  }
  return { ...base, kind: "topup", baht: Number(row.baht), method: row.method ?? "slip", cardLast4: row.card_last4 ?? undefined, slip: extra.slip };
}

// PromptPay/card top-up: credit the coins once Opn reports the charge paid, or close it if it failed.
// Conditional on "pending", so the webhook and page polling can both call it safely.
export async function syncTopup(admin: SupabaseClient, row: WalletRow): Promise<WalletRow> {
  if (row.kind !== "topup" || row.status !== "pending" || !row.opn_charge_id) return row;
  const opn = getOpn();
  if (!opn) return row;
  const charge = await opn.charges.retrieve(row.opn_charge_id);
  let fields: Partial<WalletRow> | null = null;
  if (charge.status === "successful" && charge.paid) fields = { status: "approved", decided_at: new Date().toISOString() };
  else if (charge.status === "failed" || charge.status === "expired") {
    fields = { status: "rejected", reason: "การชำระเงินไม่สำเร็จหรือหมดเวลา", decided_at: new Date().toISOString() };
  }
  if (!fields) return row;
  const { data } = await admin.from("wallet_transactions").update(fields).eq("id", row.id).eq("status", "pending").select("*").maybeSingle();
  return (data as WalletRow | null) ?? row;
}
