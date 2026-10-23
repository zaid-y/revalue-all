import { NextResponse } from "next/server";
import { releaseOrder, type OrderRow } from "@/lib/orders";
import { syncPayout } from "@/lib/payouts";
import { getAdminSupabase } from "@/lib/supabase/server";

// Daily job (vercel.json crons): release orders whose 72-hour window has passed, then move every
// unfinished payout forward. Vercel sends CRON_SECRET as a bearer token; anyone else is refused.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ error: "database not configured" }, { status: 503 });

  const result = { released: 0, payoutsChecked: 0, errors: 0 };

  const { data: due } = await admin.from("orders").select("*").eq("status", "shipped").lte("release_after", new Date().toISOString()).limit(200);
  for (const order of (due ?? []) as OrderRow[]) {
    try {
      if ((await releaseOrder(admin, order)).status === "released") result.released++;
    } catch (e) {
      result.errors++;
      console.error(`auto-release ${order.id} failed`, e);
    }
  }

  const { data: open } = await admin.from("orders").select("*").in("payout_status", ["waiting_account", "queued", "failed"]).limit(200);
  for (const order of (open ?? []) as OrderRow[]) {
    try {
      await syncPayout(admin, order);
      result.payoutsChecked++;
    } catch (e) {
      result.errors++;
      console.error(`payout sync ${order.id} failed`, e);
    }
  }

  console.log("cron payouts", result);
  return NextResponse.json(result);
}
