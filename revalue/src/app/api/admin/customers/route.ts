import { NextResponse } from "next/server";
import { requireHead } from "@/lib/admin";

// Customers for the head admin: search by email or display name, plus the latest audit entries.
export async function GET(req: Request) {
  const auth = await requireHead();
  if ("error" in auth) return auth.error;
  const { admin } = auth;
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();

  // shortcut: first 1,000 accounts in one page; page through listUsers when there are more.
  const [{ data: users, error }, { data: profiles }, { data: staff }, { data: audit }] = await Promise.all([
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin.from("profiles").select("id, display_name, verified, blocked, sales_count"),
    admin.from("staff_roles").select("email, role"),
    admin.from("admin_audit").select("created_at, actor_email, target_email, action, detail, reason").order("created_at", { ascending: false }).limit(30),
  ]);
  if (error) return NextResponse.json({ error: "โหลดรายชื่อไม่สำเร็จ" }, { status: 500 });
  const profileOf = new Map((profiles ?? []).map((p) => [p.id, p]));
  const roleOf = new Map((staff ?? []).map((s) => [s.email, s.role as string]));
  const envAdmins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());

  const customers = users.users
    .map((u) => {
      const email = (u.email ?? "").toLowerCase();
      const p = profileOf.get(u.id);
      return {
        id: u.id,
        email,
        name: p?.display_name ?? "",
        verified: Boolean(p?.verified),
        blocked: Boolean(p?.blocked),
        sales: p?.sales_count ?? 0,
        role: roleOf.get(email) ?? (envAdmins.includes(email) ? "admin" : null),
        created: u.created_at,
      };
    })
    .filter((c) => !q || c.email.includes(q) || c.name.toLowerCase().includes(q))
    .sort((a, b) => b.created.localeCompare(a.created))
    .slice(0, 50);

  return NextResponse.json({ customers, audit: audit ?? [], total: users.users.length });
}
