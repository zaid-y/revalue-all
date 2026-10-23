import { NextResponse } from "next/server";
import { requireUser } from "@/lib/admin";
import { rateLimit } from "@/lib/rateLimit";
import { newRef, toTx, type WalletRow } from "@/lib/walletServer";
import { checkBankAccount, checkWithdraw, digitsOnly, formatCoins, withdrawQuote, WITHDRAW, COIN } from "@/lib/walletRules";

// Ask to cash out. The coins are held at once (wallet_request_withdraw locks the user's wallet and
// re-checks the balance), and staff send the money after review.
export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  let body: { coins?: unknown; account?: { bank?: unknown; accountNumber?: unknown; accountName?: unknown } };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const coins = Number(body.coins);
  const account = {
    bank: String(body.account?.bank ?? ""),
    accountNumber: digitsOnly(String(body.account?.accountNumber ?? "")),
    accountName: String(body.account?.accountName ?? "").trim().replace(/\s+/g, " "),
  };
  // Same rules as the page; never trust amounts from the browser. The balance check happens in the database.
  const amountError = checkWithdraw(coins, WITHDRAW.maxCoins);
  if (amountError) return NextResponse.json({ error: amountError }, { status: 400 });
  const accountErrors = Object.values(checkBankAccount(account));
  if (accountErrors.length) return NextResponse.json({ error: accountErrors[0] }, { status: 400 });
  if (!rateLimit(`withdraw:${user.id}`, 5, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "ขอถอนบ่อยเกินไป ลองใหม่ภายหลัง" }, { status: 429 });
  }

  const q = withdrawQuote(coins);
  const { data, error } = await admin.rpc("wallet_request_withdraw", {
    p_user: user.id,
    p_ref: newRef("WD"),
    p_coins: coins,
    p_fee: q.fee,
    p_baht: q.baht,
    p_bank: account.bank,
    p_number: account.accountNumber,
    p_name: account.accountName,
  });
  if (error) {
    if (error.message.includes("insufficient_coins")) {
      return NextResponse.json({ error: `${COIN}ไม่พอ ใช้ได้ ${formatCoins(Number(error.hint ?? 0))} ${COIN}` }, { status: 400 });
    }
    console.error("withdraw request failed", error);
    return NextResponse.json({ error: "ส่งคำขอถอนไม่สำเร็จ" }, { status: 500 });
  }
  return NextResponse.json({ tx: toTx(data as WalletRow) });
}
