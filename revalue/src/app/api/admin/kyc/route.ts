import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";

// Identity checks for staff: pending ones with short-lived links to the ID photos, plus recent decisions.
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const { data, error } = await admin.from("kyc_requests").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) return NextResponse.json({ error: "โหลดคำขอไม่สำเร็จ" }, { status: 500 });
  const rows = data ?? [];
  const { data: profiles } = rows.length
    ? await admin.from("profiles").select("id, display_name").in("id", rows.map((r) => r.user_id))
    : { data: [] };
  const nameById = new Map((profiles ?? []).map((p) => [p.id, p.display_name as string]));

  // Signed links expire in 10 minutes, so the photos never sit at a public address.
  const paths = rows.flatMap((r) => [r.id_photo_path, r.selfie_path]).filter(Boolean) as string[];
  const { data: signed } = paths.length ? await admin.storage.from("kyc").createSignedUrls(paths, 600) : { data: [] };
  const urlByPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  const kyc = rows.map((r) => ({
    userId: r.user_id,
    displayName: nameById.get(r.user_id) ?? "ผู้ใช้",
    fullName: r.full_name,
    idMasked: r.id_masked,
    idPhoto: urlByPath.get(r.id_photo_path) ?? "",
    selfie: urlByPath.get(r.selfie_path) ?? "",
    status: r.status,
    reason: r.reason ?? undefined,
    createdAt: r.created_at,
    decidedAt: r.decided_at ?? undefined,
  }));
  return NextResponse.json({ kyc });
}
