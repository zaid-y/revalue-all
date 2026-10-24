import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { askLeader, loadAgentSettings, type LeaderMessage } from "@/lib/agents";
import { AIBusyError, AIUnavailableError } from "@/lib/ai";
import { rateLimit } from "@/lib/rateLimit";

// One turn with the staff leader AI. Staff only; the AIs read data and recommend, they never act.
// Every question lands in ai_activity (when the table exists) for the management page.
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

  const settings = await loadAgentSettings(admin);
  // Each question costs several AI calls, and the free tier has a small daily quota.
  // shortcut: in-memory per server instance, so the limit is approximate on Vercel; move to the activity table if it's abused.
  if (!rateLimit(`leader:${user.id}`, settings.hourlyLimit, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: `ถามได้ไม่เกิน ${settings.hourlyLimit} ครั้งต่อชั่วโมง ลองใหม่ในอีกสักครู่` }, { status: 429 });
  }

  const started = Date.now();
  const log = (row: { asked?: string[]; findings?: number; reply?: string; ai_calls?: number; error?: string }) =>
    admin
      .from("ai_activity")
      .insert({ admin_id: user.id, question: messages.at(-1)!.content, ms: Date.now() - started, ...row })
      .then(({ error }) => error && console.warn("ai_activity not saved:", error.message)); // table missing until the migration runs

  try {
    const out = await askLeader(admin, messages, settings);
    await log({ asked: out.asked, findings: out.findings.length, reply: out.reply.slice(0, 4000), ai_calls: out.calls });
    return NextResponse.json(out);
  } catch (err) {
    const busy = err instanceof AIBusyError || err instanceof AIUnavailableError;
    await log({ error: busy ? (err as Error).message : `ผิดพลาด: ${String(err).slice(0, 300)}` });
    if (busy) return NextResponse.json({ error: (err as Error).message }, { status: 503 });
    console.error("leader AI failed", err);
    return NextResponse.json({ error: "หัวหน้า AI ตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
}
