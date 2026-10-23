import { NextResponse } from "next/server";
import { isAdminEmail } from "@/lib/admin";
import { getServerSupabase } from "@/lib/supabase/server";

// Whether the signed-in user is staff, so menus can show the admin link. The admin pages and
// routes still check this themselves; hiding the link is only a convenience.
export async function GET() {
  const supabase = await getServerSupabase();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  return NextResponse.json({ admin: isAdminEmail(user?.email) });
}
