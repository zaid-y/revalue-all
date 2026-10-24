import { NextResponse } from "next/server";
import { abandonOrder, releaseAfterFromNow, releaseOrder, syncOrder, type OrderRow } from "@/lib/orders";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";

async function load(id: string) {
  const supabase = await getServerSupabase();
  const admin = getAdminSupabase();
  if (!supabase || !admin) return { error: NextResponse.json({ error: "ยังไม่ได้ตั้งค่าฐานข้อมูล" }, { status: 503 }) };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  const { data } = await admin.from("orders").select("*").eq("id", id).maybeSingle();
  const order = data as OrderRow | null;
  if (!order || (order.buyer_id !== user.id && order.seller_id !== user.id)) {
    return { error: NextResponse.json({ error: "ไม่พบคำสั่งซื้อ" }, { status: 404 }) };
  }
  return { admin, user, order };
}

// Refresh payment status and the auto-release timer.
export async function GET(_req: Request, ctx: RouteContext<"/api/orders/[id]">) {
  const { id } = await ctx.params;
  const loaded = await load(id);
  if ("error" in loaded) return loaded.error;
  try {
    const { order, qrUrl } = await syncOrder(loaded.admin, loaded.order);
    return NextResponse.json({ order, qrUrl });
  } catch (e) {
    console.error("order sync failed", e);
    return NextResponse.json({ order: loaded.order, qrUrl: null });
  }
}

// Buyer or seller moves the order forward.
export async function POST(req: Request, ctx: RouteContext<"/api/orders/[id]">) {
  const { id } = await ctx.params;
  const loaded = await load(id);
  if ("error" in loaded) return loaded.error;
  const { admin, user, order } = loaded;

  let body: { action?: string; trackingNumber?: string; reason?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const isBuyer = user.id === order.buyer_id;
  const isSeller = user.id === order.seller_id;
  const update = async (fields: Partial<OrderRow>) => {
    const { data } = await admin.from("orders").update(fields).eq("id", order.id).eq("status", order.status).select("*").maybeSingle();
    return data
      ? NextResponse.json({ order: data })
      : NextResponse.json({ error: "สถานะคำสั่งซื้อเปลี่ยนไปแล้ว ลองรีเฟรช" }, { status: 409 });
  };

  switch (body.action) {
    case "ship": {
      const tracking = String(body.trackingNumber ?? "").trim().slice(0, 40);
      if (!isSeller || order.status !== "held") return NextResponse.json({ error: "ทำรายการนี้ไม่ได้" }, { status: 403 });
      if (tracking.length < 6) return NextResponse.json({ error: "กรุณาใส่เลขพัสดุ" }, { status: 400 });
      return update({ status: "shipped", tracking_number: tracking, shipped_at: new Date().toISOString(), release_after: releaseAfterFromNow() });
    }
    case "confirm": {
      if (!isBuyer || order.status !== "shipped") return NextResponse.json({ error: "ทำรายการนี้ไม่ได้" }, { status: 403 });
      return NextResponse.json({ order: await releaseOrder(admin, order) });
    }
    case "dispute": {
      const reason = String(body.reason ?? "").slice(0, 200);
      if (!isBuyer || !["held", "shipped"].includes(order.status)) return NextResponse.json({ error: "ทำรายการนี้ไม่ได้" }, { status: 403 });
      if (!reason) return NextResponse.json({ error: "กรุณาเลือกปัญหา" }, { status: 400 });
      return update({ status: "dispute", dispute_reason: reason });
    }
    case "cancel": {
      // The buyer closed the QR without paying; frees the item instead of holding it until the QR expires.
      if (!isBuyer || order.status !== "awaiting_payment") return NextResponse.json({ error: "ทำรายการนี้ไม่ได้" }, { status: 403 });
      try {
        return NextResponse.json({ order: await abandonOrder(admin, order) });
      } catch (e) {
        // Couldn't ask Opn whether it was paid: keep the order rather than risk cancelling a paid one.
        console.error("cancel failed", e);
        return NextResponse.json({ error: "ยกเลิกไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
      }
    }
    default:
      return NextResponse.json({ error: "ไม่รู้จักคำสั่งนี้" }, { status: 400 });
  }
}
