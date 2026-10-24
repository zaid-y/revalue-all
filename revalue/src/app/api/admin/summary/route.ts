import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { listingFlags } from "@/lib/agentChecks";

// Counts of work waiting for staff, for the admin home page. No AI: plain counts, so it is instant and free.
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const [withdrawals, slips, disputes, kyc, listings] = await Promise.all([
    count(admin.from("wallet_transactions").select("id", { count: "exact", head: true }).eq("status", "pending").eq("kind", "withdraw")),
    count(admin.from("wallet_transactions").select("id", { count: "exact", head: true }).eq("status", "pending").eq("kind", "topup").eq("method", "slip")),
    count(admin.from("orders").select("id", { count: "exact", head: true }).eq("status", "dispute")),
    // The table may not exist before its migration; then there is nothing to check.
    count(admin.from("kyc_requests").select("user_id", { count: "exact", head: true }).eq("status", "pending")),
    admin.from("listings").select("title, description, price, market_low, market_high").eq("status", "active").order("created_at", { ascending: false }).limit(500),
  ]);
  // shortcut: checks the newest 500 listings with the same fixed rules as the AI helper; page through them when listings grow.
  const flagged = (listings.data ?? []).filter((l) => listingFlags(l).length).length;

  return NextResponse.json({ withdrawals, slips, disputes, kyc, flagged });
}
