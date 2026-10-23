import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { opnBankBrand } from "@/lib/fees";
import { getOpn } from "@/lib/opn";
import { createRecipient } from "@/lib/payouts";
import { toTx, type WalletRow } from "@/lib/walletServer";

// Staff decision on a pending request. Approving a slip top-up credits the coins; approving a
// withdrawal sends the money with an Opn transfer first, then records it; rejecting a withdrawal
// gives the coins back (wallet_decide only moves rows that are still pending).
export async function POST(req: Request, ctx: RouteContext<"/api/admin/wallet/[id]">) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;
  const { id } = await ctx.params;

  let body: { decision?: unknown; reason?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const decision = body.decision;
  const reason = String(body.reason ?? "").trim().slice(0, 200) || null;
  if (decision !== "approved" && decision !== "rejected") return NextResponse.json({ error: "ไม่รู้จักคำตัดสินนี้" }, { status: 400 });
  if (decision === "rejected" && !reason) return NextResponse.json({ error: "ใส่เหตุผลที่ปฏิเสธ ผู้ใช้จะเห็นข้อความนี้" }, { status: 400 });

  const { data } = await admin.from("wallet_transactions").select("*").eq("id", id).maybeSingle();
  const row = data as WalletRow | null;
  if (!row) return NextResponse.json({ error: "ไม่พบคำขอ" }, { status: 404 });
  if (row.status !== "pending") return NextResponse.json({ error: "คำขอนี้ถูกตัดสินไปแล้ว" }, { status: 409 });
  if (row.kind === "topup" && row.method !== "slip") {
    return NextResponse.json({ error: "รายการ PromptPay/บัตรอนุมัติเองเมื่อชำระสำเร็จ" }, { status: 400 });
  }

  // Withdrawal approved: send the money first, so coins are never marked paid without a transfer.
  let transferId: string | null = null;
  if (row.kind === "withdraw" && decision === "approved") {
    const opn = getOpn();
    if (!opn) return NextResponse.json({ error: "ระบบชำระเงินยังไม่ได้ตั้งค่า" }, { status: 503 });
    try {
      const { data: owner } = await admin.auth.admin.getUserById(row.user_id);
      const recipient = await createRecipient({
        name: row.account_name ?? "",
        email: owner.user?.email ?? "",
        brand: opnBankBrand(row.bank_code ?? ""),
        number: row.account_number ?? "",
      });
      const transfer = await opn.transfers.create({
        amount: Math.round(Number(row.baht) * 100), // satang
        recipient: recipient.id,
        metadata: { wallet_tx_id: row.id },
      } as Parameters<typeof opn.transfers.create>[0]);
      transferId = transfer.id;
    } catch (e) {
      console.error(`wallet withdraw ${row.id} transfer failed`, e);
      return NextResponse.json({ error: "โอนเงินไม่สำเร็จ ตรวจเลขบัญชี แล้วลองใหม่ หรือปฏิเสธพร้อมเหตุผล" }, { status: 502 });
    }
  }

  const { data: decided, error } = await admin.rpc("wallet_decide", {
    p_id: row.id,
    p_status: decision,
    p_reason: reason,
    p_admin: user.id,
    p_transfer: transferId,
  });
  if (error) {
    // Someone else decided first: take back the transfer we just made, if it hasn't been sent.
    if (transferId) await getOpn()?.transfers.destroy(transferId).catch(() => {});
    if (error.message.includes("already_decided")) return NextResponse.json({ error: "คำขอนี้ถูกตัดสินไปแล้ว" }, { status: 409 });
    console.error("wallet decide failed", error);
    return NextResponse.json({ error: "บันทึกไม่สำเร็จ" }, { status: 500 });
  }
  console.log(`wallet ${row.ref} ${decision} by ${user.email}${transferId ? ` (transfer ${transferId})` : ""}`);
  return NextResponse.json({ tx: toTx(decided as WalletRow) });
}
