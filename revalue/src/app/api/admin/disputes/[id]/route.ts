import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { refundOrder, releaseOrder, type OrderRow } from "@/lib/orders";

// Decide a dispute: pay the seller ("release") or refund the buyer ("refund").
export async function POST(req: Request, ctx: RouteContext<"/api/admin/disputes/[id]">) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;
  const { id } = await ctx.params;

  let decision: unknown;
  try {
    decision = (await req.json()).decision;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (decision !== "release" && decision !== "refund") {
    return NextResponse.json({ error: "ไม่รู้จักคำตัดสินนี้" }, { status: 400 });
  }

  const { data } = await admin.from("orders").select("*").eq("id", id).maybeSingle();
  const order = data as OrderRow | null;
  if (!order) return NextResponse.json({ error: "ไม่พบคำสั่งซื้อ" }, { status: 404 });
  if (order.status !== "dispute") return NextResponse.json({ error: "เคสนี้ถูกตัดสินไปแล้ว ลองรีเฟรช" }, { status: 409 });

  const updated = decision === "release" ? await releaseOrder(admin, order) : await refundOrder(admin, order);
  // Both helpers only move the order out of "dispute", so a second click or another admin gets this.
  if (updated.status === "dispute") return NextResponse.json({ error: "เคสนี้ถูกตัดสินไปแล้ว ลองรีเฟรช" }, { status: 409 });

  // shortcut: the decision record is this log line only; add decided_by/decided_at columns before real money.
  console.log(`dispute ${order.id} decided "${decision}" by ${user.email}`);
  return NextResponse.json({ order: updated });
}
