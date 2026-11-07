import { NextResponse } from "next/server";
import { requireUser } from "@/lib/admin";
import { getOpn, promptPayQr } from "@/lib/opn";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { newRef, toTx, type WalletRow } from "@/lib/walletServer";
import { checkTopup, coinsForBaht } from "@/lib/walletRules";

// Start a top-up: a pending row plus an Opn charge. PromptPay returns a QR; a card is charged with
// the one-time token Omise.js made in the browser (card numbers never reach this server) and may
// need 3-D Secure, in which case the browser is sent to authorizeUri. Coins are credited only when
// Opn reports the charge paid (webhook or GET /api/wallet/topup/[id]).
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  let opn;
  try {
    opn = getOpn();
  } catch (e) {
    console.error("opn setup", e);
    return NextResponse.json({ error: "ระบบชำระเงินยังไม่ได้ตั้งค่า" }, { status: 500 });
  }
  if (!opn) return NextResponse.json({ error: "ระบบชำระเงินยังไม่ได้ตั้งค่า" }, { status: 503 });

  let body: { baht?: unknown; method?: unknown; token?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const baht = Number(body.baht);
  const method = body.method;
  const amountError = checkTopup(baht);
  if (amountError) return NextResponse.json({ error: amountError }, { status: 400 });
  if (method !== "promptpay" && method !== "card") return NextResponse.json({ error: "เลือกวิธีชำระเงิน" }, { status: 400 });
  if (method === "card" && (typeof body.token !== "string" || !body.token.startsWith("tokn_"))) {
    return NextResponse.json({ error: "ข้อมูลบัตรไม่ถูกต้อง ลองใหม่อีกครั้ง" }, { status: 400 });
  }
  if (!rateLimit(`topup:${user.id}`, 20, 60 * 60 * 1000).ok || !rateLimit(`topup-ip:${clientIp(req)}`, 40, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "สร้างรายการเติมเงินบ่อยเกินไป ลองใหม่ภายหลัง" }, { status: 429 });
  }

  const { data: inserted, error } = await admin
    .from("wallet_transactions")
    .insert({ user_id: user.id, ref: newRef("TP"), kind: "topup", status: "pending", coins: coinsForBaht(baht), baht, method })
    .select("*")
    .single();
  if (error || !inserted) return NextResponse.json({ error: "สร้างรายการไม่สำเร็จ" }, { status: 500 });
  let row = inserted as WalletRow;

  try {
    const amount = baht * 100; // satang
    const origin = new URL(req.url).origin;
    const charge =
      method === "promptpay"
        ? await opn.charges.create({
            amount,
            currency: "thb",
            source: { type: "promptpay", amount, currency: "thb" },
            description: `ReValue coins ${row.ref}`,
            metadata: { wallet_tx_id: row.id },
          })
        : await opn.charges.create({
            amount,
            currency: "thb",
            card: body.token as string,
            return_uri: `${origin}/wallet/topup?return=${row.id}`,
            description: `ReValue coins ${row.ref}`,
            metadata: { wallet_tx_id: row.id },
          });
    const card = (charge as { card?: { last_digits?: string } }).card;
    const { data } = await admin
      .from("wallet_transactions")
      .update({ opn_charge_id: charge.id, card_last4: card?.last_digits ?? null })
      .eq("id", row.id)
      .select("*")
      .single();
    row = data as WalletRow;
    // A card without 3-D Secure can be paid already; otherwise this is a no-op until it is.
    if (charge.status === "successful" && charge.paid) {
      const { data: paid } = await admin
        .from("wallet_transactions")
        .update({ status: "approved", decided_at: new Date().toISOString() })
        .eq("id", row.id)
        .eq("status", "pending")
        .select("*")
        .single();
      if (paid) row = paid as WalletRow;
    } else if (charge.status === "failed") {
      await admin.from("wallet_transactions").update({ status: "rejected", reason: "บัตรถูกปฏิเสธ", decided_at: new Date().toISOString() }).eq("id", row.id);
      return NextResponse.json({ error: "บัตรถูกปฏิเสธ ลองบัตรอื่น หรือเลือกวิธีชำระอื่น" }, { status: 402 });
    }
    return NextResponse.json({
      tx: toTx(row),
      qrUrl: method === "promptpay" ? promptPayQr(charge) : null,
      authorizeUri: (charge as { authorize_uri?: string }).authorize_uri && row.status === "pending" ? (charge as { authorize_uri?: string }).authorize_uri : null,
    });
  } catch (e) {
    console.error("wallet charge failed", e);
    await admin.from("wallet_transactions").update({ status: "rejected", reason: "สร้างการชำระเงินไม่สำเร็จ", decided_at: new Date().toISOString() }).eq("id", row.id);
    return NextResponse.json({ error: "สร้างการชำระเงินไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
}
