import { NextResponse } from "next/server";
import { buyerFee } from "@/lib/fees";
import { getOpn, promptPayQr } from "@/lib/opn";
import { cancelOrder, type OrderRow } from "@/lib/orders";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";

// Buyer starts a purchase: reserve the listing, create the order, create a PromptPay charge.
export async function POST(req: Request) {
  const supabase = await getServerSupabase();
  const admin = getAdminSupabase();
  let opn;
  try {
    opn = getOpn();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  if (!supabase || !admin || !opn) {
    return NextResponse.json({ error: "ระบบชำระเงินยังไม่ได้ตั้งค่า (ดู SETUP.md)" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนซื้อ" }, { status: 401 });

  let listingId = "";
  try {
    listingId = String((await req.json()).listingId ?? "");
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const { data: listing } = await admin.from("listings").select("id, seller_id, title, price, status").eq("id", listingId).maybeSingle();
  if (!listing) return NextResponse.json({ error: "ไม่พบสินค้านี้" }, { status: 404 });
  if (listing.seller_id === user.id) return NextResponse.json({ error: "ซื้อสินค้าของตัวเองไม่ได้" }, { status: 400 });

  // Reserve only if still active, so two buyers can't pay for the same item.
  const { data: reserved } = await admin
    .from("listings")
    .update({ status: "reserved" })
    .eq("id", listing.id)
    .eq("status", "active")
    .select("id")
    .maybeSingle();
  if (!reserved) return NextResponse.json({ error: "สินค้านี้มีคนกำลังซื้ออยู่หรือขายไปแล้ว" }, { status: 409 });

  const fee = buyerFee(listing.price);
  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({ listing_id: listing.id, buyer_id: user.id, seller_id: listing.seller_id, title: listing.title, amount: listing.price, buyer_fee: fee })
    .select("*")
    .single();
  if (orderError || !order) {
    await admin.from("listings").update({ status: "active" }).eq("id", listing.id);
    return NextResponse.json({ error: "สร้างคำสั่งซื้อไม่สำเร็จ" }, { status: 500 });
  }

  try {
    const amount = (listing.price + fee) * 100; // satang: item price plus buyer protection fee
    const charge = await opn.charges.create({
      amount,
      currency: "thb",
      source: { type: "promptpay", amount, currency: "thb" },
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
