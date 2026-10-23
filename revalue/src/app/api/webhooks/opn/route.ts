import { NextResponse } from "next/server";
import { syncOrder, type OrderRow } from "@/lib/orders";
import { getAdminSupabase } from "@/lib/supabase/server";
import { syncTopup, type WalletRow } from "@/lib/walletServer";

// Opn calls this when a charge completes. The body is not trusted: we only take the charge id
// from it and re-read the real status from Opn's API inside syncOrder.
export async function POST(req: Request) {
  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ ok: false }, { status: 503 });

  let chargeId = "";
  try {
    const event = await req.json();
    if (event?.data?.object === "charge") chargeId = String(event.data.id ?? "");
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!chargeId.startsWith("chrg_")) return NextResponse.json({ ok: true });

  const { data } = await admin.from("orders").select("*").eq("opn_charge_id", chargeId).maybeSingle();
  if (data) await syncOrder(admin, data as OrderRow);
  // Or a coin top-up: credit it once Opn confirms the charge.
  const { data: topup } = await admin.from("wallet_transactions").select("*").eq("opn_charge_id", chargeId).maybeSingle();
  if (topup) await syncTopup(admin, topup as WalletRow);
  return NextResponse.json({ ok: true });
}
