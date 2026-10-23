import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { PHOTO_BUCKET } from "@/lib/config";

// Every listing in any status, newest first, with its seller.
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const { data, error } = await admin
    .from("listings")
    .select("id, seller_id, title, description, category, condition, price, market_low, market_high, photo_path, status, created_at, profiles!listings_seller_id_fkey(display_name)")
    .order("created_at", { ascending: false })
    // shortcut: one page of 1000; add paging when the marketplace outgrows it.
    .limit(1000);
  if (error) return NextResponse.json({ error: "โหลดประกาศไม่สำเร็จ" }, { status: 500 });

  const listings = (data ?? []).map(({ photo_path, profiles, ...l }) => ({
    ...l,
    photoUrl: photo_path ? admin.storage.from(PHOTO_BUCKET).getPublicUrl(photo_path).data.publicUrl : null,
    sellerName: (profiles as unknown as { display_name: string } | null)?.display_name ?? "ไม่ทราบชื่อ",
  }));
  return NextResponse.json({ listings });
}
