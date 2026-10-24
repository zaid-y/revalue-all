import { NextResponse } from "next/server";
import { AIBusyError, AIUnavailableError, speakThai } from "@/lib/ai";
import { clientIp, rateLimit } from "@/lib/rateLimit";

// The assistant's spoken reply. The client falls back to the browser's own voice on any error.
export async function POST(req: Request) {
  let text: string;
  try {
    text = String((await req.json()).text ?? "").trim().slice(0, 600);
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (!text) return NextResponse.json({ error: "ไม่มีข้อความ" }, { status: 400 });
  if (!rateLimit(`tts:${clientIp(req)}`, 60, 60 * 60 * 1000).ok) return NextResponse.json({ error: "ใช้เสียงบ่อยเกินไป" }, { status: 429 });

  try {
    const { audio, mimeType } = await speakThai(text);
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": mimeType, "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AIBusyError || err instanceof AIUnavailableError) return NextResponse.json({ error: err.message }, { status: 503 });
    console.error("tts failed", err);
    return NextResponse.json({ error: "สร้างเสียงไม่สำเร็จ" }, { status: 502 });
  }
}
