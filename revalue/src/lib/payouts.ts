import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { payoutAmount } from "./fees";
import { getOpn } from "./opn";
import type { OrderRow } from "./orders";

// Payouts end an order with real money movement: Opn transfers the money from ReValue's Opn
// balance to the receiver's bank account (PromptPay charges can't be refunded through Opn, so
// refunds are transfers too). Status: waiting_account → queued → paid | failed.

async function setPayout(admin: SupabaseClient, order: OrderRow, fields: Partial<OrderRow>) {
  const { data } = await admin.from("orders").update(fields).eq("id", order.id).select("*").maybeSingle();
  return (data as OrderRow | null) ?? { ...order, ...fields };
}

// Start the payout for an order that was just released (to the seller) or refunded (to the buyer).
// Safe to call again: it only acts when no transfer exists yet.
export async function startPayout(admin: SupabaseClient, order: OrderRow, to: "seller" | "buyer"): Promise<OrderRow> {
  if (order.opn_transfer_id && order.payout_status !== "failed") return order;
  const amount = payoutAmount(order, to);
  const receiver = to === "seller" ? order.seller_id : order.buyer_id;

  const { data: account } = await admin.from("payout_accounts").select("opn_recipient_id").eq("user_id", receiver).maybeSingle();
  if (!account) return setPayout(admin, order, { payout_to: to, payout_amount: amount, payout_status: "waiting_account", payout_error: null });

  const opn = getOpn();
  if (!opn) return setPayout(admin, order, { payout_to: to, payout_amount: amount, payout_status: "failed", payout_error: "ระบบชำระเงินยังไม่ได้ตั้งค่า" });
  try {
    const transfer = await opn.transfers.create({
      amount: amount * 100, // satang
      recipient: account.opn_recipient_id,
      metadata: { order_id: order.id, payout_to: to },
    } as Parameters<typeof opn.transfers.create>[0]);
    return setPayout(admin, order, { payout_to: to, payout_amount: amount, payout_status: "queued", opn_transfer_id: transfer.id, payout_error: null });
  } catch (e) {
    console.error(`payout for order ${order.id} failed`, e);
    return setPayout(admin, order, { payout_to: to, payout_amount: amount, payout_status: "failed", payout_error: (e as Error).message.slice(0, 200) });
  }
}

// Move a payout forward: start it once the receiver has a bank account, retry a failed one,
// or record that Opn has paid or failed a queued transfer. Run by the daily job.
export async function syncPayout(admin: SupabaseClient, order: OrderRow): Promise<OrderRow> {
  if (!order.payout_to) return order;
  if (order.payout_status === "waiting_account" || order.payout_status === "failed") {
    return startPayout(admin, order, order.payout_to);
  }
  if (order.payout_status === "queued" && order.opn_transfer_id) {
    const opn = getOpn();
    if (!opn) return order;
    const transfer = await opn.transfers.retrieve(order.opn_transfer_id);
    if (transfer.paid) return setPayout(admin, order, { payout_status: "paid" });
    if (transfer.failure_code) {
      return setPayout(admin, order, { payout_status: "failed", payout_error: `${transfer.failure_code}: ${transfer.failure_message ?? ""}`.slice(0, 200) });
    }
  }
  return order;
}

// Opn recipient for a user's bank account. In test mode, Opn leaves new recipients unverified
// until someone marks them; live mode verifies the account with the bank itself.
export async function createRecipient(input: { name: string; email: string; brand: string; number: string }) {
  const opn = getOpn();
  if (!opn) throw new Error("ระบบชำระเงินยังไม่ได้ตั้งค่า");
  const recipient = await opn.recipients.create({
    name: input.name,
    email: input.email,
    type: "individual",
    bank_account: { brand: input.brand, number: input.number, name: input.name },
    // The SDK types describe other countries' bank fields; Thailand's API takes `brand`.
  } as unknown as Parameters<typeof opn.recipients.create>[0]);
  const secretKey = process.env.OPN_SECRET_KEY ?? "";
  if (secretKey.startsWith("skey_test_")) {
    // Test mode only: stand in for the bank check so test transfers can complete.
    await fetch(`https://api.omise.co/recipients/${recipient.id}/verify`, {
      method: "PATCH",
      headers: { Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}` },
    });
  }
  return recipient;
}
