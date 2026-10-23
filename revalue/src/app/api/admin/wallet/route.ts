import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { SLIP_BUCKET, toTx, type WalletRow } from "@/lib/walletServer";

// Every user's wallet rows for the staff queue, with display names and short-lived slip links.
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  // shortcut: newest 500 rows; add paging when the queue outgrows it.
  const { data, error } = await admin.from("wallet_transactions").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) return NextResponse.json({ error: "โหลดรายการไม่สำเร็จ" }, { status: 500 });
  const rows = (data ?? []) as WalletRow[];

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const { data: profiles } = userIds.length ? await admin.from("profiles").select("id, display_name").in("id", userIds) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.display_name as string]));

  const slipPaths = rows.map((r) => r.slip_path).filter((p): p is string => Boolean(p));
  const { data: signed } = slipPaths.length ? await admin.storage.from(SLIP_BUCKET).createSignedUrls(slipPaths, 600) : { data: [] };
  const slipUrl = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  const txs = rows.map((r) =>
    toTx(r, {
      // The page labels the admin's own rows "คุณ (บัญชีนี้)".
      ownerName: r.user_id === user.id ? undefined : (names.get(r.user_id) ?? "ไม่ทราบชื่อ"),
      slip: r.slip_path ? (slipUrl.get(r.slip_path) ?? undefined) : undefined,
    }),
  );
  return NextResponse.json({ txs });
}
