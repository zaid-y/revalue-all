import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HOLD_HOURS } from "./config";
import { getOpn, promptPayQr } from "./opn";
import { startPayout } from "./payouts";

export type OrderRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  title: string;
  amount: number;
  status: "awaiting_payment" | "held" | "shipped" | "released" | "dispute" | "refunded" | "cancelled";
  opn_charge_id: string | null;
  tracking_number: string | null;
  dispute_reason: string | null;
  paid_at: string | null;
  shipped_at: string | null;
  release_after: string | null;
  released_at: string | null;
  created_at: string;
  buyer_fee: number;
  payout_to: "seller" | "buyer" | null;
  payout_amount: number | null;
  payout_status: "waiting_account" | "queued" | "paid" | "failed" | null;
  opn_transfer_id: string | null;
  payout_error: string | null;
  pay_method: "promptpay" | "coins";
};

const now = () => new Date().toISOString();

async function patch(admin: SupabaseClient, order: OrderRow, fields: Partial<OrderRow>, fromStatus = order.status) {
  // Conditional on the current status, so two concurrent requests can't both transition it.
  const { data } = await admin.from("orders").update(fields).eq("id", order.id).eq("status", fromStatus).select("*").maybeSingle();
  return (data as OrderRow | null) ?? order;
}

export async function cancelOrder(admin: SupabaseClient, order: OrderRow) {
  const updated = await patch(admin, order, { status: "cancelled" });
  await admin.from("listings").update({ status: "active" }).eq("id", order.listing_id).eq("status", "reserved");
  return updated;
}

// The buyer closed the PromptPay QR without paying: cancel, so the item is for sale again at once.
// Opn can't void a PromptPay QR early, so check it wasn't paid a moment ago (then the order is kept),
// and syncOrder handles a QR that is still paid later.
export async function abandonOrder(admin: SupabaseClient, order: OrderRow) {
  const { order: synced } = await syncOrder(admin, order);
  return synced.status === "awaiting_payment" ? cancelOrder(admin, synced) : synced;
}

export async function releaseOrder(admin: SupabaseClient, order: OrderRow) {
  const updated = await patch(admin, order, { status: "released", released_at: now() });
  if (updated.status === "released" && order.status !== "released") {
    await admin.from("listings").update({ status: "sold" }).eq("id", order.listing_id);
    const { data: seller } = await admin.from("profiles").select("sales_count").eq("id", order.seller_id).single();
    await admin.from("profiles").update({ sales_count: (seller?.sales_count ?? 0) + 1 }).eq("id", order.seller_id);
    return startPayout(admin, updated, "seller");
  }
  return updated;
}

// A dispute decided for the buyer: the order is refunded and the listing becomes available again.
export async function refundOrder(admin: SupabaseClient, order: OrderRow) {
  const updated = await patch(admin, order, { status: "refunded" });
  if (updated.status === "refunded" && order.status !== "refunded") {
    await admin.from("listings").update({ status: "active" }).eq("id", order.listing_id).eq("status", "reserved");
    if (order.pay_method === "coins") {
      // Paid with coins: give them back by voiding the purchase row (it then stops counting).
      await admin.from("wallet_transactions").update({ status: "rejected", decided_at: new Date().toISOString() }).eq("order_id", order.id).eq("kind", "purchase");
      return updated;
    }
    // PromptPay charges can't be refunded through Opn, so the money goes back as a transfer.
    return startPayout(admin, updated, "buyer");
  }
  return updated;
}

// Bring an order up to date with Opn and the release timer. Returns the order and, while
// unpaid, the PromptPay QR to show the buyer.
export async function syncOrder(admin: SupabaseClient, order: OrderRow): Promise<{ order: OrderRow; qrUrl: string | null }> {
  let qrUrl: string | null = null;

  if (order.status === "awaiting_payment" && order.opn_charge_id) {
    const opn = getOpn();
    if (opn) {
      const charge = await opn.charges.retrieve(order.opn_charge_id);
      if (charge.status === "successful" && charge.paid) {
        order = await patch(admin, order, { status: "held", paid_at: charge.paid_at ?? now() });
      } else if (charge.status === "failed" || charge.status === "expired") {
        order = await cancelOrder(admin, order);
      } else {
        qrUrl = promptPayQr(charge);
      }
    }
  }

  // A QR paid after the buyer cancelled. Item still for sale: the order goes ahead as paid.
  // Sold to someone else meanwhile: the buyer gets the money back, like a refunded dispute.
  if (order.status === "cancelled" && order.opn_charge_id && !order.paid_at) {
    const opn = getOpn();
    const charge = opn ? await opn.charges.retrieve(order.opn_charge_id) : null;
    if (charge?.status === "successful" && charge.paid) {
      const paid_at = charge.paid_at ?? now();
      const { data: again } = await admin.from("listings").update({ status: "reserved" }).eq("id", order.listing_id).eq("status", "active").select("id").maybeSingle();
      if (again) {
        order = await patch(admin, order, { status: "held", paid_at });
      } else {
        const refunded = await patch(admin, order, { status: "refunded", paid_at });
        order = refunded.status === "refunded" ? await startPayout(admin, refunded, "buyer") : refunded;
      }
    }
  }

  if (order.status === "shipped" && order.release_after && new Date(order.release_after) <= new Date()) {
    order = await releaseOrder(admin, order);
  }

  return { order, qrUrl };
}

export function releaseAfterFromNow() {
  return new Date(Date.now() + HOLD_HOURS * 3600 * 1000).toISOString();
}
