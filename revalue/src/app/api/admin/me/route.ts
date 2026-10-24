import { NextResponse } from "next/server";
import { staffRole } from "@/lib/admin";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";

// Whether the signed-in user is staff (and head admin), so menus can show the admin links. The admin pages
// and routes still check this themselves; hiding the link is only a convenience.
// Staff are verified sellers by definition, so this also sets their badge (once; later calls change nothing).
export async function GET() {
  const supabase = await getServerSupabase();
  const service = getAdminSupabase();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const role = service && user ? await staffRole(service, user.email) : null;
  if (role && user) await service!.from("profiles").update({ verified: true }).eq("id", user.id).eq("verified", false);
  return NextResponse.json({ admin: Boolean(role), head: role === "head" });
}
