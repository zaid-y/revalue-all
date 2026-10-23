import { NextResponse } from "next/server";
import { opnBankBrand } from "@/lib/fees";
import type { OrderRow } from "@/lib/orders";
import { createRecipient, startPayout } from "@/lib/payouts";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";
import { BANKS } from "@/lib/walletRules";

async function signedIn() {
  const supabase = await getServerSupabase();
  const admin = getAdminSupabase();
  if (!supabase || !admin) return { error: NextResponse.json({ error: "ยังไม่ได้ตั้งค่าฐานข้อมูล" }, { status: 503 }) };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }) };
  return { admin, user };
}

// The signed-in user's payout account (bank and last digits only).
export async function GET() {
  const auth = await signedIn();
  if ("error" in auth) return auth.error;
  const { data } = await auth.admin.from("payout_accounts").select("bank_code, last_digits, account_name, updated_at").eq("user_id", auth.user.id).maybeSingle();
  return NextResponse.json({ account: data ?? null });
}

// Save or replace it. The full account number goes only to Opn.
export async function POST(req: Request) {
  const auth = await signedIn();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  let body: { bankCode?: unknown; accountNumber?: unknown; accountName?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const bankCode = String(body.bankCode ?? "");
  const accountNumber = String(body.accountNumber ?? "").replace(/[\s-]/g, "");
  const accountName = String(body.accountName ?? "").trim();
  if (!BANKS.some((b) => b.code === bankCode)) return NextResponse.json({ error: "เลือกธนาคาร" }, { status: 400 });
  if (!/^\d{10,15}$/.test(accountNumber)) return NextResponse.json({ error: "เลขบัญชีต้องเป็นตัวเลข 10–15 หลัก" }, { status: 400 });
  if (accountName.length < 2 || accountName.length > 100) return NextResponse.json({ error: "ใส่ชื่อบัญชีให้ตรงกับสมุดบัญชี" }, { status: 400 });

  let recipientId: string;
  try {
    const recipient = await createRecipient({ name: accountName, email: user.email ?? "", brand: opnBankBrand(bankCode), number: accountNumber });
    if (recipient.failure_code) return NextResponse.json({ error: "ธนาคารตรวจบัญชีนี้ไม่ผ่าน ตรวจเลขบัญชีและชื่ออีกครั้ง" }, { status: 400 });
    recipientId = recipient.id;
  } catch (e) {
    console.error("create recipient failed", e);
    return NextResponse.json({ error: "บันทึกบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 502 });
  }

  const account = { bank_code: bankCode, last_digits: accountNumber.slice(-4), account_name: accountName, updated_at: new Date().toISOString() };
  const { error } = await admin.from("payout_accounts").upsert({ user_id: user.id, opn_recipient_id: recipientId, ...account });
  if (error) return NextResponse.json({ error: "บันทึกบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง" }, { status: 500 });

  // Money that was waiting for this account goes out now.
  const { data: waiting } = await admin
    .from("orders")
    .select("*")
    .eq("payout_status", "waiting_account")
    .or(`and(payout_to.eq.seller,seller_id.eq.${user.id}),and(payout_to.eq.buyer,buyer_id.eq.${user.id})`);
  for (const order of (waiting ?? []) as OrderRow[]) await startPayout(admin, order, order.payout_to!);

  return NextResponse.json({ account, startedPayouts: waiting?.length ?? 0 });
}
