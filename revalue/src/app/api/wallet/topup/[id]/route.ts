import { NextResponse } from "next/server";
import { requireUser } from "@/lib/admin";
import { syncTopup, toTx, type WalletRow } from "@/lib/walletServer";

// Polled by the top-up page while a PromptPay QR is shown, and after a card's 3-D Secure redirect.
export async function GET(_req: Request, ctx: RouteContext<"/api/wallet/topup/[id]">) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;
  const { id } = await ctx.params;

  const { data } = await admin.from("wallet_transactions").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!data) return NextResponse.json({ error: "ไม่พบรายการ" }, { status: 404 });
  try {
    return NextResponse.json({ tx: toTx(await syncTopup(admin, data as WalletRow)) });
  } catch (e) {
    console.error("wallet topup sync failed", e);
    return NextResponse.json({ tx: toTx(data as WalletRow) });
  }
}
