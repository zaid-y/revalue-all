import { NextResponse } from "next/server";
import { AIBusyError, AIUnavailableError, checkExtraPhotos } from "@/lib/ai";
import { SUPABASE_URL } from "@/lib/config";
import { MAX_PHOTOS } from "@/lib/photos";
import { rateLimit } from "@/lib/rateLimit";
import { getServerSupabase } from "@/lib/supabase/server";

const HOUR = 60 * 60 * 1000;
const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024;

// Checks the seller's extra photos against the item. Body: { title, main?: dataUrl or saved photo link, photos: dataUrl[] }.
// Returns { results: [{ ok, reason }] }, one per photo in `photos`.
export async function POST(req: Request) {
  const supabase = await getServerSupabase();
  const user = (await supabase?.auth.getUser())?.data.user;
  // Without Supabase (local demo) there is no sign-in to require.
  if (supabase && !user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });

  let body: { title?: string; main?: string; photos?: string[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const parse = (url: string) => {
    const m = /^data:([^;]+);base64,(.+)$/.exec(url);
    return m && MEDIA_TYPES.includes(m[1]) && (m[2].length * 3) / 4 <= MAX_BYTES ? { mediaType: m[1], data: m[2] } : null;
  };
  const photos = (body.photos ?? []).slice(0, MAX_PHOTOS).map(parse);
  if (!photos.length || photos.some((p) => !p)) return NextResponse.json({ error: "รองรับเฉพาะรูป JPG, PNG, WEBP หรือ GIF ไม่เกิน 5 MB" }, { status: 400 });
  const main = body.main ? (parse(body.main) ?? (await savedPhoto(body.main))) : null;
  const title = String(body.title ?? "").slice(0, 120);

  if (!rateLimit(`check-photos:${user?.id ?? "demo"}`, 60, HOUR).ok) return NextResponse.json({ error: "ตรวจรูปครบโควต้าแล้ว ลองใหม่ภายหลัง" }, { status: 429 });

  try {
    const checked = await checkExtraPhotos(title, main ? [main, ...photos.map((p) => p!)] : photos.map((p) => p!));
    // The model answers for the extra photos only; a missing answer counts as not checked, so it fails closed.
    const results = photos.map((_, i) => checked[i] ?? { ok: false, reason: "AI ตรวจรูปนี้ไม่สำเร็จ ลองใส่ใหม่" });
    return NextResponse.json({ results });
  } catch (err) {
    if (err instanceof AIBusyError) return NextResponse.json({ error: err.message }, { status: 503 });
    // No AI key (local demo): photos can't be checked, so let them through.
    if (err instanceof AIUnavailableError) return NextResponse.json({ results: photos.map(() => ({ ok: true, reason: "" })) });
    console.error("check-photos failed", err);
    return NextResponse.json({ error: "ตรวจรูปไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
}

// A listing's saved main photo (edit dialog). Only our own public bucket, so the server never fetches other sites.
async function savedPhoto(url: string) {
  if (!SUPABASE_URL || !url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/listing-photos/`)) return null;
  try {
    const res = await fetch(url);
    const mediaType = res.headers.get("content-type") ?? "";
    const buf = Buffer.from(await res.arrayBuffer());
    return res.ok && MEDIA_TYPES.includes(mediaType) && buf.length <= MAX_BYTES ? { mediaType, data: buf.toString("base64") } : null;
  } catch {
    return null;
  }
}
