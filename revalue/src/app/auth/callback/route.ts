import { NextResponse } from "next/server";
import { safeNext } from "@/lib/safeRedirect";
import { getServerSupabase } from "@/lib/supabase/server";

// Google sends the user back here (via Supabase) with a one-time code.
// We swap it for a session cookie, then continue to where they were going.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  const fail = NextResponse.redirect(new URL(`/login?error=google&next=${encodeURIComponent(next)}`, url.origin));

  const supabase = await getServerSupabase();
  if (!code || !supabase) return fail;

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail;
  return NextResponse.redirect(new URL(next, url.origin));
}
