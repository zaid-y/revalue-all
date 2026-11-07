import { NextResponse } from "next/server";
import { AIBusyError, AIUnavailableError, analyzePhoto, type DetectedItem } from "@/lib/ai";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { marketSig } from "@/lib/marketSig";
import { getServerSupabase } from "@/lib/supabase/server";

const HOUR = 60 * 60 * 1000;

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type MediaType = (typeof MEDIA_TYPES)[number];
const MAX_BYTES = 5 * 1024 * 1024;

// Shown when no API key is configured, so the flow can still be demoed.
const DEMO_ITEMS: DetectedItem[] = [
  { name: "แจ็คเก็ตยีนส์", title: "แจ็คเก็ตยีนส์ ไซซ์ M สภาพดี", category: "เสื้อผ้าและแฟชั่น", condition: "ดี", description: "ใส่ไม่กี่ครั้ง ไม่มีรอยขาด", newPrice: 1500, priceFast: 400, priceMid: 450, priceHigh: 520, confidence: "medium", box: { x: 0, y: 0, w: 0.5, h: 1 } },
  { name: "รองเท้าผ้าใบสีขาว", title: "รองเท้าผ้าใบสีขาว สภาพดี ใส่ 3 ครั้ง", category: "เสื้อผ้าและแฟชั่น", condition: "ดีมาก", description: "ใส่ไปแค่ 3 ครั้ง พื้นยังใหม่", newPrice: 2500, priceFast: 1100, priceMid: 1200, priceHigh: 1350, confidence: "high", box: { x: 0.5, y: 0, w: 0.5, h: 0.5 } },
  { name: "หูฟังไร้สาย", title: "หูฟังไร้สาย พร้อมกล่องชาร์จ", category: "คอมพิวเตอร์และไอที", condition: "ดี", description: "เสียงปกติ แบตใช้ได้ มีรอยที่กล่องเล็กน้อย", newPrice: 1990, priceFast: 700, priceMid: 800, priceHigh: 900, confidence: "medium", box: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } },
];

// Lets /api/listings tell a scanned market range from a made-up one.
const signed = (item: DetectedItem) => ({ ...item, sig: marketSig(item.priceFast, item.priceHigh, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "") });

export async function POST(req: Request) {
  let body: { image?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const match = /^data:([^;]+);base64,(.+)$/.exec(body.image ?? "");
  if (!match || !MEDIA_TYPES.includes(match[1] as MediaType)) {
    return NextResponse.json({ error: "รองรับเฉพาะรูป JPG, PNG, WEBP หรือ GIF" }, { status: 400 });
  }
  const [, mediaType, data] = match;
  if ((data.length * 3) / 4 > MAX_BYTES) {
    return NextResponse.json({ error: "รูปใหญ่เกิน 5 MB" }, { status: 400 });
  }

  // Each scan costs real money: visitors get a few free tries, signed-in users more.
  const user = (await (await getServerSupabase())?.auth.getUser())?.data.user;
  const limit = user ? rateLimit(`analyze:u:${user.id}`, 30, HOUR) : rateLimit(`analyze:ip:${clientIp(req)}`, 5, HOUR);
  if (!limit.ok) {
    const wait = Math.ceil(limit.retryAfterSec / 60);
    return NextResponse.json(
      { error: user ? `สแกนครบโควต้าแล้ว ลองใหม่ในอีก ${wait} นาที` : `สแกนฟรีครบแล้ว เข้าสู่ระบบเพื่อสแกนต่อ หรือรอ ${wait} นาที` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  try {
    const { items, notProducts } = await analyzePhoto(data, mediaType as MediaType);
    return NextResponse.json({ items: items.map(signed), notProducts, demo: false });
  } catch (err) {
    // Busy is temporary: ask the user to retry rather than showing demo items for their photo.
    if (err instanceof AIBusyError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof AIUnavailableError) {
      return NextResponse.json({ items: DEMO_ITEMS.map(signed), demo: true, notice: err.message });
    }
    console.error("analyze failed", err);
    return NextResponse.json({ error: "วิเคราะห์รูปไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
}
