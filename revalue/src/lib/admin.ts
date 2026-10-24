import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";

export type StaffRole = "admin" | "head" | null;

// Admins: emails in ADMIN_EMAILS (server-only) or in the staff_roles table. Head admins come only
// from staff_roles, and can manage customers and staff on /admin/customers.
export async function staffRole(admin: SupabaseClient, email: string | null | undefined): Promise<StaffRole> {
  if (!email) return null;
  const e = email.toLowerCase();
  // Missing table (before its migration) reads as no row, so ADMIN_EMAILS keeps working on its own.
  const { data } = await admin.from("staff_roles").select("role").eq("email", e).maybeSingle();
  if (data?.role === "head") return "head";
  const envAdmins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  return data?.role === "admin" || envAdmins.includes(e) ? "admin" : null;
}

async function signedIn(): Promise<{ error: NextResponse } | { admin: SupabaseClient; user: User }> {
  const supabase = await getServerSupabase();
  const admin = getAdminSupabase();
  if (!supabase || !admin) return { error: NextResponse.json({ error: "ยังไม่ได้ตั้งค่าฐานข้อมูล" }, { status: 503 }) };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  return { admin, user };
}

// For route handlers that act for the signed-in user: the user plus a service-role client, or an error response.
export const requireUser = signedIn;

// For admin route handlers: the signed-in admin plus a service-role client, or an error response.
export async function requireAdmin(): Promise<{ error: NextResponse } | { admin: SupabaseClient; user: User; role: "admin" | "head" }> {
  const s = await signedIn();
  if ("error" in s) return s;
  const role = await staffRole(s.admin, s.user.email);
  if (!role) return { error: NextResponse.json({ error: "บัญชีนี้ไม่มีสิทธิ์ผู้ดูแล" }, { status: 403 }) };
  return { ...s, role };
}

// For head-admin route handlers: managing customers' coins, profiles, blocks and staff.
export async function requireHead() {
  const s = await requireAdmin();
  if ("error" in s) return s;
  if (s.role !== "head") return { error: NextResponse.json({ error: "เฉพาะหัวหน้าแอดมินเท่านั้น" }, { status: 403 }) };
  return s;
}
