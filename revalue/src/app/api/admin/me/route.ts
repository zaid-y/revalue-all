import { NextResponse } from "next/server";
import { isAdminEmail } from "@/lib/admin";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";

// Whether the signed-in user is staff, so menus can show the admin link. The admin pages and
// routes still check this themselves; hiding the link is only a convenience.
// Staff are verified sellers by definition, so this also sets their badge (once; later calls change nothing).
export async function GET() {
  const supabase = await getServerSupabase();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  const admin = isAdminEmail(user?.email);
  if (admin && user) await getAdminSupabase()?.from("profiles").update({ verified: true }).eq("id", user.id).eq("verified", false);
  return NextResponse.json({ admin });
}
