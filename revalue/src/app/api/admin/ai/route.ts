import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { askLeader, type LeaderMessage } from "@/lib/agents";
import { AIBusyError, AIUnavailableError } from "@/lib/ai";
import { rateLimit } from "@/lib/rateLimit";

// One turn with the staff leader AI. Staff only; the AIs read data and recommend, they never act.
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  let messages: LeaderMessage[];
  try {
    const body = await req.json();
    messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter((m: LeaderMessage) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
      .slice(-8)
      .map((m: LeaderMessage) => ({ role: m.role, content: m.content.slice(0, 600) }));
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (messages.at(-1)?.role !== "user") return NextResponse.json({ error: "พิมพ์คำถามก่อน" }, { status: 400 });
  // Each question costs several AI calls, and the free tier has a small daily quota.
  if (!rateLimit(`leader:${user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "ถามบ่อยเกินไป ลองใหม่ในอีกสักครู่" }, { status: 429 });

  try {
    return NextResponse.json(await askLeader(admin, messages));
  } catch (err) {
    if (err instanceof AIBusyError || err instanceof AIUnavailableError) return NextResponse.json({ error: err.message }, { status: 503 });
    console.error("leader AI failed", err);
    return NextResponse.json({ error: "หัวหน้า AI ตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
}
