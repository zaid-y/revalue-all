import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { PHOTO_BUCKET } from "@/lib/config";
import type { OrderRow } from "@/lib/orders";

// Open disputes with the evidence the team needs to decide them.
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const { data, error } = await admin.from("orders").select("*").eq("status", "dispute").order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "โหลดเคสไม่สำเร็จ" }, { status: 500 });
  const orders = (data ?? []) as OrderRow[];
  if (!orders.length) return NextResponse.json({ disputes: [] });

  const listingIds = [...new Set(orders.map((o) => o.listing_id))];
  const userIds = [...new Set(orders.flatMap((o) => [o.buyer_id, o.seller_id]))];
  const [{ data: listings }, { data: profiles }, emails] = await Promise.all([
    admin.from("listings").select("id, title, description, condition, price, photo_path").in("id", listingIds),
    admin.from("profiles").select("id, display_name, verified, sales_count").in("id", userIds),
    // Emails let the team contact both sides; only admins ever see them.
    Promise.all(userIds.map(async (id) => [id, (await admin.auth.admin.getUserById(id)).data.user?.email ?? null] as const)),
  ]);
  const listingById = new Map((listings ?? []).map((l) => [l.id, l]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const emailById = new Map(emails);
  const person = (id: string) => ({ ...(profileById.get(id) ?? { display_name: "ไม่ทราบชื่อ", verified: false, sales_count: 0 }), email: emailById.get(id) ?? null });

  const disputes = orders.map((o) => {
    const listing = listingById.get(o.listing_id);
    return {
      order: o,
      listing: listing && {
        ...listing,
        photoUrl: listing.photo_path ? admin.storage.from(PHOTO_BUCKET).getPublicUrl(listing.photo_path).data.publicUrl : null,
      },
      buyer: person(o.buyer_id),
      seller: person(o.seller_id),
    };
  });
  return NextResponse.json({ disputes });
}
