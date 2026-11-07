import { NextResponse } from "next/server";
import { requireUser } from "@/lib/admin";
import { marketSigOk } from "@/lib/marketSig";
import { rateLimit } from "@/lib/rateLimit";

// The only way to post a listing (browsers can't insert into the table): only verified sellers,
// and the market price range must be the one our AI scan signed.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (!rateLimit(`listings:${user.id}`, 30, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "ลงขายบ่อยเกินไป ลองใหม่ภายหลัง" }, { status: 429 });
  }

  const { data: profile } = await admin.from("profiles").select("verified, blocked").eq("id", user.id).maybeSingle();
  if (!profile?.verified || profile.blocked) return NextResponse.json({ error: "ยืนยันตัวตนก่อนลงขาย" }, { status: 403 });

  const marketLow = Number(body.marketLow);
  const marketHigh = Number(body.marketHigh);
  if (!marketSigOk(marketLow, marketHigh, String(body.sig ?? ""), process.env.SUPABASE_SERVICE_ROLE_KEY ?? "")) {
    return NextResponse.json({ error: "ข้อมูลราคาตลาดไม่ถูกต้อง สแกนรูปใหม่อีกครั้ง" }, { status: 400 });
  }

  const photoPath = typeof body.photoPath === "string" ? body.photoPath : null;
  if (photoPath && !photoPath.startsWith(`${user.id}/`)) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });

  // Title, category, condition and price limits are checked by the table itself.
  const { data, error } = await admin
    .from("listings")
    .insert({
      seller_id: user.id,
      title: String(body.title ?? ""),
      description: String(body.description ?? "").slice(0, 1000),
      category: String(body.category ?? ""),
      condition: String(body.condition ?? ""),
      price: Number(body.price),
      market_low: marketLow,
      market_high: Math.max(marketHigh, marketLow),
      photo_path: photoPath,
    })
    .select("id")
    .single();
  if (error || !data) return NextResponse.json({ error: "บันทึกประกาศไม่สำเร็จ" }, { status: 400 });
  return NextResponse.json({ id: data.id });
}
