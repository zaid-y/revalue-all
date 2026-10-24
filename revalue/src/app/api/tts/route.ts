import { NextResponse } from "next/server";
import { AIBusyError, AIUnavailableError, speakThai } from "@/lib/ai";
import { clientIp, rateLimit } from "@/lib/rateLimit";

// The assistant's spoken reply, streamed as raw 16-bit mono PCM (sample rate in X-Sample-Rate) so the
// browser starts playing on the first piece. The client falls back to the browser's own voice on any error.
export async function POST(req: Request) {
  let text: string;
  try {
    text = String((await req.json()).text ?? "").trim().slice(0, 600);
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (!text) return NextResponse.json({ error: "ไม่มีข้อความ" }, { status: 400 });
  if (!rateLimit(`tts:${clientIp(req)}`, 60, 60 * 60 * 1000).ok) return NextResponse.json({ error: "ใช้เสียงบ่อยเกินไป" }, { status: 429 });

  let voice;
  try {
    voice = await speakThai(text);
  } catch (err) {
    if (err instanceof AIBusyError || err instanceof AIUnavailableError) return NextResponse.json({ error: err.message }, { status: 503 });
    console.error("tts failed", err);
    return NextResponse.json({ error: "สร้างเสียงไม่สำเร็จ" }, { status: 502 });
  }
  const { chunks, rate } = voice;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await chunks.next();
        if (next.done) controller.close();
        else controller.enqueue(new Uint8Array(next.value));
      } catch (err) {
        console.error("tts stream broke", err); // the browser plays what already arrived
        controller.close();
      }
    },
    cancel() {
      void chunks.return(undefined); // listener stopped (muted, closed, new reply): stop asking Gemini
    },
  });
  return new Response(body, { headers: { "Content-Type": "audio/l16", "X-Sample-Rate": String(rate), "Cache-Control": "no-store" } });
}
