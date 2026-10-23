import { NextResponse } from "next/server";
import { requireUser } from "@/lib/admin";
import { syncTopup, toTx, type WalletRow } from "@/lib/walletServer";

// The signed-in user's wallet rows, newest first. Unfinished PromptPay/card top-ups are checked
// with Opn first, so a payment made a moment ago shows up. The page computes the balance from the rows.
export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  const { data, error } = await admin.from("wallet_transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(200);
  if (error) return NextResponse.json({ error: "โหลดกระเป๋าไม่สำเร็จ" }, { status: 500 });

  const rows = await Promise.all(
    ((data ?? []) as WalletRow[]).map((r) => (r.status === "pending" && r.opn_charge_id ? syncTopup(admin, r).catch(() => r) : r)),
  );
  // The public key lets the browser turn a card into a one-time token (Omise.js); it is not a secret.
  return NextResponse.json({ txs: rows.map((r) => toTx(r)), publicKey: process.env.OPN_PUBLIC_KEY ?? null });
}
