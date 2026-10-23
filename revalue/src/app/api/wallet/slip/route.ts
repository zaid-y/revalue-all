import { NextResponse } from "next/server";
import { requireUser } from "@/lib/admin";
import { rateLimit } from "@/lib/rateLimit";
import { newRef, SLIP_BUCKET, toTx, type WalletRow } from "@/lib/walletServer";
import { checkTopup, coinsForBaht } from "@/lib/walletRules";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// Bank-transfer top-up: save the slip privately and queue it for staff. No coins until approved.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  let body: { baht?: unknown; slip?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const baht = Number(body.baht);
  const amountError = checkTopup(baht);
  if (amountError) return NextResponse.json({ error: amountError }, { status: 400 });
  const match = /^data:([^;]+);base64,(.+)$/.exec(String(body.slip ?? ""));
  if (!match || !TYPES.includes(match[1])) return NextResponse.json({ error: "แนบได้เฉพาะรูปภาพ (JPG, PNG)" }, { status: 400 });
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 10 * 1024 * 1024) return NextResponse.json({ error: "รูปใหญ่เกิน 10 MB" }, { status: 400 });
  if (!rateLimit(`slip:${user.id}`, 10, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "ส่งสลิปบ่อยเกินไป ลองใหม่ภายหลัง" }, { status: 429 });
  }

  const path = `${user.id}/${crypto.randomUUID()}.${match[1].split("/")[1]}`;
  const up = await admin.storage.from(SLIP_BUCKET).upload(path, bytes, { contentType: match[1] });
  if (up.error) return NextResponse.json({ error: "อัปโหลดสลิปไม่สำเร็จ" }, { status: 500 });

  const { data, error } = await admin
    .from("wallet_transactions")
    .insert({ user_id: user.id, ref: newRef("TP"), kind: "topup", status: "pending", coins: coinsForBaht(baht), baht, method: "slip", slip_path: path })
    .select("*")
    .single();
  if (error || !data) {
    await admin.storage.from(SLIP_BUCKET).remove([path]); // don't keep an orphan slip
    return NextResponse.json({ error: "ส่งสลิปไม่สำเร็จ" }, { status: 500 });
  }
  return NextResponse.json({ tx: toTx(data as WalletRow) });
}
