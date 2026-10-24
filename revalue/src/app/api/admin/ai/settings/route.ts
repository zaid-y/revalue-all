import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { AGENT_KEYS, loadAgentSettings, type AgentKey } from "@/lib/agents";

// Google's free Gemini quota resets at midnight Pacific time, so "today" is counted from then.
function sincePacificMidnight(now = new Date()) {
  const pt = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const midnight = new Date(pt);
  midnight.setHours(0, 0, 0, 0);
  return new Date(now.getTime() - (pt.getTime() - midnight.getTime())).toISOString();
}

// Settings, recent activity and today's usage for the AI management page.
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const settings = await loadAgentSettings(admin);
  const since = sincePacificMidnight();
  const [{ data: recent }, { data: today }] = await Promise.all([
    admin.from("ai_activity").select("id, created_at, admin_id, question, asked, findings, reply, ms, ai_calls, error").order("created_at", { ascending: false }).limit(50),
    admin.from("ai_activity").select("ai_calls, error").gte("created_at", since).limit(5000),
  ]);
  const adminIds = [...new Set((recent ?? []).map((r) => r.admin_id).filter(Boolean))] as string[];
  const emails = new Map(await Promise.all(adminIds.map(async (id) => [id, (await admin.auth.admin.getUserById(id)).data.user?.email ?? "ผู้ดูแล"] as const)));

  return NextResponse.json({
    settings,
    activity: (recent ?? []).map((r) => ({ ...r, admin: r.admin_id ? emails.get(r.admin_id) : null })),
    usage: {
      since,
      questions: today?.length ?? 0,
      aiCalls: (today ?? []).reduce((s, r) => s + (r.ai_calls ?? 0), 0),
      errors: (today ?? []).filter((r) => r.error).length,
    },
  });
}

// Change one agent: on/off, extra rules, and (leader only) the questions-per-hour limit.
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  let body: { agent?: unknown; enabled?: unknown; extraRules?: unknown; hourlyLimit?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (!AGENT_KEYS.includes(body.agent as AgentKey)) return NextResponse.json({ error: "ไม่รู้จัก AI ตัวนี้" }, { status: 400 });
  const patch: Record<string, unknown> = { agent: body.agent, updated_at: new Date().toISOString(), updated_by: user.id };
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== "boolean") return NextResponse.json({ error: "ค่าเปิด/ปิดไม่ถูกต้อง" }, { status: 400 });
    patch.enabled = body.enabled;
  }
  if (body.extraRules !== undefined) {
    if (typeof body.extraRules !== "string" || body.extraRules.length > 1000) return NextResponse.json({ error: "กฎเพิ่มเติมยาวได้ไม่เกิน 1,000 ตัวอักษร" }, { status: 400 });
    patch.extra_rules = body.extraRules.trim();
  }
  if (body.hourlyLimit !== undefined) {
    const n = Number(body.hourlyLimit);
    if (body.agent !== "leader" || !Number.isInteger(n) || n < 1 || n > 500) return NextResponse.json({ error: "จำนวนครั้งต่อชั่วโมงต้องเป็น 1-500" }, { status: 400 });
    patch.hourly_limit = n;
  }

  const { error } = await admin.from("ai_agents").upsert(patch);
  if (error) {
    const missing = /relation|does not exist|schema cache/i.test(error.message);
    return NextResponse.json({ error: missing ? "ยังไม่ได้รันไฟล์ supabase/migrations/2026-10-24-ai-agents.sql" : "บันทึกไม่สำเร็จ" }, { status: missing ? 503 : 500 });
  }
  return NextResponse.json({ settings: await loadAgentSettings(admin) });
}
