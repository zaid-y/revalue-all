import { NextResponse } from "next/server";
import { getOpn, promptPayQr } from "@/lib/opn";
import { cancelOrder, type OrderRow } from "@/lib/orders";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";
import { COIN, formatCoins } from "@/lib/walletRules";
import { newRef } from "@/lib/walletServer";

const QR_MINUTES = 15;
const MAX_UNPAID = 3;

// Buyer starts a purchase: reserve the listing, create the order, then either create a PromptPay
// charge or pay at once with coins.
export async function POST(req: Request) {
  const supabase = await getServerSupabase();
  const admin = getAdminSupabase();
  let opn;
  try {
    opn = getOpn();
  } catch (e) {
    console.error("opn setup", e);
    return NextResponse.json({ error: "ระบบชำระเงินยังไม่ได้ตั้งค่า" }, { status: 500 });
  }
  if (!supabase || !admin || !opn) {
    return NextResponse.json({ error: "ระบบชำระเงินยังไม่ได้ตั้งค่า (ดู SETUP.md)" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนซื้อ" }, { status: 401 });

  let listingId = "";
  let payWithCoins = false;
  try {
    const body = await req.json();
    listingId = String(body.listingId ?? "");
    payWithCoins = body.method === "coins";
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const { data: listing } = await admin.from("listings").select("id, seller_id, title, price, status").eq("id", listingId).maybeSingle();
  if (!listing) return NextResponse.json({ error: "ไม่พบสินค้านี้" }, { status: 404 });
  if (listing.seller_id === user.id) return NextResponse.json({ error: "ซื้อสินค้าของตัวเองไม่ได้" }, { status: 400 });

  // Each unpaid QR holds an item for 15 minutes: stop one person holding many. Counted in the database,
  // so it works across servers, and only recent orders count, so an abandoned QR never locks anyone out.
  const { count: unpaid } = await admin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("buyer_id", user.id)
    .eq("status", "awaiting_payment")
    .gte("created_at", new Date(Date.now() - QR_MINUTES * 60_000).toISOString());
  if ((unpaid ?? 0) >= MAX_UNPAID) return NextResponse.json({ error: "มีรายการรอชำระอยู่หลายรายการ จ่ายหรือยกเลิกก่อน" }, { status: 429 });

  // Reserve only if still active, so two buyers can't pay for the same item.
  const { data: reserved } = await admin
    .from("listings")
    .update({ status: "reserved" })
    .eq("id", listing.id)
    .eq("status", "active")
    .select("id")
    .maybeSingle();
  if (!reserved) return NextResponse.json({ error: "สินค้านี้มีคนกำลังซื้ออยู่หรือขายไปแล้ว" }, { status: 409 });

  // The buyer pays the item price only; ReValue's 5% comes out of the seller's payout (fees.ts payoutAmount).
  const fee = 0;
  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({
      listing_id: listing.id,
      buyer_id: user.id,
      seller_id: listing.seller_id,
      title: listing.title,
      amount: listing.price,
      buyer_fee: fee,
      pay_method: payWithCoins ? "coins" : "promptpay",
    })
    .select("*")
    .single();
  if (orderError || !order) {
    await admin.from("listings").update({ status: "active" }).eq("id", listing.id);
    return NextResponse.json({ error: "สร้างคำสั่งซื้อไม่สำเร็จ" }, { status: 500 });
  }

  if (payWithCoins) {
    // 1 coin = 1 baht. wallet_buy locks the buyer's wallet and checks the balance in one step.
    const { error: coinError } = await admin.rpc("wallet_buy", {
      p_user: user.id,
      p_ref: newRef("PU"),
      p_coins: listing.price + fee,
      p_order: order.id,
      p_title: listing.title,
    });
    if (coinError) {
      await cancelOrder(admin, order as OrderRow);
      if (coinError.message.includes("insufficient_coins")) {
        return NextResponse.json({ error: `${COIN}ไม่พอ ใช้ได้ ${formatCoins(Number(coinError.hint ?? 0))} ${COIN}` }, { status: 400 });
      }
      console.error("coin payment failed", coinError);
      return NextResponse.json({ error: "จ่ายด้วยคอยน์ไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 500 });
    }
    await admin.from("orders").update({ status: "held", paid_at: new Date().toISOString() }).eq("id", order.id);
    return NextResponse.json({ orderId: order.id, paid: true, price: listing.price, fee, total: listing.price + fee });
  }

  try {
    const amount = (listing.price + fee) * 100; // satang
    const charge = await opn.charges.create({
      amount,
      currency: "thb",
      source: { type: "promptpay", amount, currency: "thb" },
      // Opn's default is 24 hours, which kept items "being bought" all day after an abandoned QR.
      expires_at: new Date(Date.now() + QR_MINUTES * 60_000).toISOString(),
      description: `ReValue ${order.id}`,
      metadata: { order_id: order.id },
    });
    await admin.from("orders").update({ opn_charge_id: charge.id }).eq("id", order.id);
    return NextResponse.json({ orderId: order.id, qrUrl: promptPayQr(charge), expiresAt: charge.expires_at, price: listing.price, fee, total: listing.price + fee });
  } catch (e) {
    console.error("opn charge failed", e);
    await cancelOrder(admin, order as OrderRow);
    return NextResponse.json({ error: "สร้างการชำระเงินไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
}
