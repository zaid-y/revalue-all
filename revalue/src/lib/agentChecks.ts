// Fixed rules the helper AIs start from, so the obvious red flags never depend on the AI noticing them.

const HOUR = 3_600_000;

// Phrases that pull a buyer off the platform, where the escrow can't protect them.
const OFF_PLATFORM = /line\s*id|ไลน์|แอดไลน์|โอนตรง|โอนก่อน|โอนเข้าบัญชี|เลขบัญชี|พร้อมเพย์|promptpay|\b0\d{8,9}\b|\b\d{3}-?\d-?\d{5}-?\d\b/i;

export function listingFlags(l: { title: string; description: string; price: number; market_low: number; market_high: number }) {
  const flags: string[] = [];
  if (l.market_low > 0 && l.price < l.market_low * 0.5) flags.push("ราคาต่ำกว่าตลาดเกินครึ่ง");
  if (l.market_high > 0 && l.price > l.market_high * 2) flags.push("ราคาสูงกว่าตลาดเกิน 2 เท่า");
  if (OFF_PLATFORM.test(`${l.title} ${l.description}`)) flags.push("ชวนติดต่อหรือโอนเงินนอกระบบ");
  return flags;
}

export function withdrawFlags(w: { coins: number; created_at: string }, available: number | null, pendingCount: number, now = Date.now()) {
  const flags: string[] = [];
  // wallet_available already subtracts pending withdrawals, so below zero means asking for more than they have.
  if (available !== null && available < 0) flags.push("ขอถอนเกินยอดคงเหลือ");
  if (pendingCount > 1) flags.push(`มีคำขอถอนค้าง ${pendingCount} รายการ`);
  if (now - Date.parse(w.created_at) > 24 * HOUR) flags.push("รอเกิน 24 ชม.");
  return flags;
}

export function orderFlags(o: { status: string; created_at: string; paid_at: string | null; release_after: string | null; payout_status: string | null }, now = Date.now()) {
  const flags: string[] = [];
  if (o.status === "awaiting_payment" && now - Date.parse(o.created_at) > 30 * 60_000) flags.push("QR หมดอายุแล้วแต่ยังไม่ยกเลิก สินค้ายังถูกจอง");
  if (o.status === "held" && o.paid_at && now - Date.parse(o.paid_at) > 72 * HOUR) flags.push("จ่ายแล้วเกิน 72 ชม. ผู้ขายยังไม่ส่งของ");
  if (o.status === "shipped" && o.release_after && Date.parse(o.release_after) < now) flags.push("ครบเวลาแล้วแต่ยังไม่ปล่อยเงิน");
  if (o.payout_status === "failed") flags.push("โอนเงินไม่สำเร็จ");
  if (o.payout_status === "waiting_account") flags.push("รอผู้รับใส่บัญชีธนาคาร");
  return flags;
}
