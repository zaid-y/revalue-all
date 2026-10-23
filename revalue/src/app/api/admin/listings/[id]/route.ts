import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { CATEGORIES, type Category } from "@/lib/listings";

const CONDITIONS = ["ดีมาก", "ดี", "พอใช้"];

// Edit a listing or hide/restore it. Reserved and sold listings belong to an order, so they stay locked.
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/listings/[id]">) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;
  const { id } = await ctx.params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const { data: current } = await admin.from("listings").select("id, status").eq("id", id).maybeSingle();
  if (!current) return NextResponse.json({ error: "ไม่พบประกาศ" }, { status: 404 });
  if (current.status === "reserved" || current.status === "sold") {
    return NextResponse.json({ error: "ประกาศนี้มีคำสั่งซื้ออยู่ แก้ไขไม่ได้" }, { status: 409 });
  }

  // Same limits as the database rules, checked here so the admin gets a clear message.
  const fields: Record<string, string | number> = {};
  if (body.status !== undefined) {
    if (body.status !== "active" && body.status !== "removed") return NextResponse.json({ error: "สถานะไม่ถูกต้อง" }, { status: 400 });
    fields.status = body.status;
  }
  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (title.length < 3 || title.length > 120) return NextResponse.json({ error: "ชื่อประกาศต้องยาว 3–120 ตัวอักษร" }, { status: 400 });
    fields.title = title;
  }
  if (body.description !== undefined) fields.description = String(body.description).slice(0, 2000);
  if (body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isInteger(price) || price < 20 || price > 200000) return NextResponse.json({ error: "ราคาต้องเป็น 20–200,000 บาท" }, { status: 400 });
    fields.price = price;
  }
  if (body.category !== undefined) {
    if (!CATEGORIES.includes(body.category as Category)) return NextResponse.json({ error: "หมวดหมู่ไม่ถูกต้อง" }, { status: 400 });
    fields.category = body.category as string;
  }
  if (body.condition !== undefined) {
    if (!CONDITIONS.includes(String(body.condition))) return NextResponse.json({ error: "สภาพสินค้าไม่ถูกต้อง" }, { status: 400 });
    fields.condition = String(body.condition);
  }
  if (!Object.keys(fields).length) return NextResponse.json({ error: "ไม่มีอะไรเปลี่ยน" }, { status: 400 });

  // Conditional on the status we checked, so a purchase that just happened isn't overwritten.
  const { data, error } = await admin.from("listings").update(fields).eq("id", id).eq("status", current.status).select("id, title, description, category, condition, price, status").maybeSingle();
  if (error) return NextResponse.json({ error: "บันทึกไม่สำเร็จ" }, { status: 400 });
  if (!data) return NextResponse.json({ error: "ประกาศเพิ่งมีการเปลี่ยนแปลง ลองรีเฟรช" }, { status: 409 });

  console.log(`listing ${id} changed by admin ${user.email}: ${Object.keys(fields).join(", ")}`);
  return NextResponse.json({ listing: data });
}
