import { NextResponse } from "next/server";
import { requireHead, staffRole } from "@/lib/admin";
import { checkBlock, checkCoins, checkProfile, checkRole } from "@/lib/headRules";
import { newRef } from "@/lib/walletServer";

// One customer for the head admin: details, and changes to coins, profile, block and staff role.
// Every change is written to admin_audit with who did it and why.

export async function GET(_req: Request, ctx: RouteContext<"/api/admin/customers/[id]">) {
  const auth = await requireHead();
  if ("error" in auth) return auth.error;
  const { admin } = auth;
  const { id } = await ctx.params;

  const { data: u } = await admin.auth.admin.getUserById(id);
  if (!u.user) return NextResponse.json({ error: "ไม่พบผู้ใช้" }, { status: 404 });
  const [{ data: profile }, { data: available }, { data: wallet }, { data: listings }, { data: audit }, role] = await Promise.all([
    admin.from("profiles").select("display_name, university, verified, blocked, sales_count").eq("id", id).maybeSingle(),
    admin.rpc("wallet_available", { p_user: id }),
    admin.from("wallet_transactions").select("ref, kind, status, coins, reason, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
    admin.from("listings").select("status").eq("seller_id", id),
    admin.from("admin_audit").select("created_at, actor_email, action, detail, reason").eq("target_id", id).order("created_at", { ascending: false }).limit(20),
    staffRole(admin, u.user.email),
  ]);
  const byStatus = (s: string) => (listings ?? []).filter((l) => l.status === s).length;
  return NextResponse.json({
    id,
    email: u.user.email,
    created: u.user.created_at,
    lastSignIn: u.user.last_sign_in_at,
    profile,
    available: available ?? 0,
    wallet: wallet ?? [],
    listings: { active: byStatus("active"), sold: byStatus("sold"), removed: byStatus("removed") },
    audit: audit ?? [],
    role,
  });
}

export async function POST(req: Request, ctx: RouteContext<"/api/admin/customers/[id]">) {
  const auth = await requireHead();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;
  const { id } = await ctx.params;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const { data: target } = await admin.auth.admin.getUserById(id);
  if (!target.user) return NextResponse.json({ error: "ไม่พบผู้ใช้" }, { status: 404 });
  const email = (target.user.email ?? "").toLowerCase();
  const bad = (msg: string) => NextResponse.json({ error: msg }, { status: 400 });
  const audit = (action: string, detail: Record<string, unknown>, reason?: unknown) =>
    admin.from("admin_audit").insert({
      actor_id: user.id,
      actor_email: user.email,
      target_id: id,
      target_email: email,
      action,
      detail,
      reason: typeof reason === "string" ? reason.trim().slice(0, 300) : null,
    });

  switch (body.action) {
    case "coins": {
      const { data: available } = await admin.rpc("wallet_available", { p_user: id });
      const problem = checkCoins(body.coins, body.reason, (available as number | null) ?? 0);
      if (problem) return bad(problem);
      // An approved "adjust" row, like editing in Supabase, so history and totals stay correct.
      const { error } = await admin.from("wallet_transactions").insert({
        user_id: id,
        ref: newRef("AD"),
        kind: "adjust",
        status: "approved",
        coins: body.coins,
        reason: String(body.reason).trim().slice(0, 300),
        decided_by: user.id,
        decided_at: new Date().toISOString(),
      });
      if (error) return NextResponse.json({ error: "ปรับคอยน์ไม่สำเร็จ" }, { status: 500 });
      await audit("coins", { coins: body.coins, before: available }, body.reason);
      break;
    }
    case "profile": {
      const out = checkProfile((body.profile ?? {}) as Record<string, unknown>);
      if ("error" in out) return bad(out.error);
      const { data: before } = await admin.from("profiles").select("display_name, university, verified, sales_count").eq("id", id).maybeSingle();
      const { error } = await admin.from("profiles").update(out.patch).eq("id", id);
      if (error) return NextResponse.json({ error: "บันทึกไม่สำเร็จ" }, { status: 500 });
      await audit("profile", { before, after: out.patch }, body.reason);
      break;
    }
    case "block": {
      const problem = checkBlock({ actorId: user.id, targetId: id, targetRole: await staffRole(admin, email), blocked: body.blocked, reason: body.reason });
      if (problem) return bad(problem);
      const blocked = body.blocked as boolean;
      // Banning stops new sign-ins; a session already open ends when it next refreshes (within about an hour).
      const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: blocked ? "876000h" : "none" });
      if (error) return NextResponse.json({ error: "เปลี่ยนสถานะบัญชีไม่สำเร็จ" }, { status: 500 });
      await admin.from("profiles").update({ blocked }).eq("id", id);
      if (blocked) await admin.from("listings").update({ status: "removed", hidden_by_block: true }).eq("seller_id", id).eq("status", "active");
      else await admin.from("listings").update({ status: "active", hidden_by_block: false }).eq("seller_id", id).eq("hidden_by_block", true);
      await audit(blocked ? "block" : "unblock", {}, body.reason);
      break;
    }
    case "role": {
      const [{ data: row }, { count: heads }] = await Promise.all([
        admin.from("staff_roles").select("role").eq("email", email).maybeSingle(),
        admin.from("staff_roles").select("email", { count: "exact", head: true }).eq("role", "head"),
      ]);
      const current = (row?.role as "admin" | "head" | undefined) ?? null;
      const next = body.role ?? null;
      const problem = checkRole({ actorId: user.id, targetId: id, current, next, heads: heads ?? 0 });
      if (problem) return bad(problem);
      const { error } = next
        ? await admin.from("staff_roles").upsert({ email, role: next, added_by: user.id })
        : await admin.from("staff_roles").delete().eq("email", email);
      if (error) return NextResponse.json({ error: "เปลี่ยนบทบาทไม่สำเร็จ" }, { status: 500 });
      await audit("role", { before: current, after: next }, body.reason);
      // Someone in ADMIN_EMAILS stays an admin until removed there on Vercel.
      const envAdmin = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).includes(email);
      if (!next && envAdmin) return NextResponse.json({ ok: true, note: "อีเมลนี้ยังอยู่ใน ADMIN_EMAILS บน Vercel จึงยังเป็นแอดมินอยู่ ต้องลบออกที่นั่นด้วย" });
      break;
    }
    default:
      return bad("ไม่รู้จักคำสั่งนี้");
  }
  return NextResponse.json({ ok: true });
}
