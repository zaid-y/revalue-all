import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";

// Approve or reject a seller's identity check. Approving marks the profile verified.
// Either way the ID photos are deleted: they are sensitive personal data (PDPA) and no longer needed.
export async function POST(req: Request, ctx: RouteContext<"/api/admin/kyc/[userId]">) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;
  const { userId } = await ctx.params;

  let status: unknown, reason: unknown;
  try {
    ({ status, reason } = await req.json());
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (status !== "approved" && status !== "rejected") return NextResponse.json({ error: "ไม่รู้จักคำตัดสินนี้" }, { status: 400 });
  if (status === "rejected" && (typeof reason !== "string" || !reason.trim())) {
    return NextResponse.json({ error: "ใส่เหตุผลที่ไม่อนุมัติ" }, { status: 400 });
  }

  const { data: k } = await admin.from("kyc_requests").select("*").eq("user_id", userId).maybeSingle();
  if (!k) return NextResponse.json({ error: "ไม่พบคำขอ" }, { status: 404 });
  if (k.status !== "pending") return NextResponse.json({ error: "คำขอนี้ตัดสินไปแล้ว ลองรีเฟรช" }, { status: 409 });

  // Only a still-pending row changes, so two staff deciding at once can't both win.
  const { data: updated, error } = await admin
    .from("kyc_requests")
    .update({
      status,
      reason: status === "rejected" ? String(reason).trim().slice(0, 200) : null,
      decided_at: new Date().toISOString(),
      decided_by: user.id,
      id_photo_path: null,
      selfie_path: null,
    })
    .eq("user_id", userId)
    .eq("status", "pending")
    .select("user_id");
  if (error) return NextResponse.json({ error: "บันทึกไม่สำเร็จ" }, { status: 500 });
  if (!updated?.length) return NextResponse.json({ error: "คำขอนี้ตัดสินไปแล้ว ลองรีเฟรช" }, { status: 409 });

  if (status === "approved") await admin.from("profiles").update({ verified: true }).eq("id", userId);
  const photos = [k.id_photo_path, k.selfie_path].filter(Boolean) as string[];
  if (photos.length) await admin.storage.from("kyc").remove(photos);
  return NextResponse.json({ ok: true });
}
