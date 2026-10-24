import type { Category } from "./listings";

type Condition = "ดีมาก" | "ดี" | "พอใช้";
type Prices = { priceFast: number; priceMid: number; priceHigh: number };

// Typical used price as a share of the new price in Thailand, by item type and condition.
// Tech and clothes lose value fastest; vehicles and instruments hold it. Watches, jewelry and
// collectibles are left out: they can be worth more than new, so the AI's own price stands.
// shortcut: rule-of-thumb shares; tune them from real ReValue sales once there are enough.
const SHARE: Partial<Record<Category, Record<Condition, number>>> = {};
const set = (cats: Category[], s: Record<Condition, number>) => cats.forEach((c) => (SHARE[c] = s));
set(["โทรศัพท์และแท็บเล็ต", "คอมพิวเตอร์และไอที", "เกมและอุปกรณ์เกม", "กล้องและอุปกรณ์ถ่ายภาพ", "เครื่องใช้ไฟฟ้า"], { ดีมาก: 0.6, ดี: 0.45, พอใช้: 0.3 });
set(["เสื้อผ้าและแฟชั่น", "แม่และเด็ก"], { ดีมาก: 0.45, ดี: 0.3, พอใช้: 0.15 });
set(["เฟอร์นิเจอร์", "เครื่องมือช่าง", "กีฬาและออกกำลังกาย"], { ดีมาก: 0.6, ดี: 0.45, พอใช้: 0.3 });
set(["หนังสือและการศึกษา"], { ดีมาก: 0.45, ดี: 0.35, พอใช้: 0.2 });
set(["เครื่องดนตรี"], { ดีมาก: 0.65, ดี: 0.5, พอใช้: 0.35 });
set(["รถยนต์และยานพาหนะ"], { ดีมาก: 0.75, ดี: 0.65, พอใช้: 0.5 });

// Prices people read: tens under ฿1,000, fifties under ฿10,000, hundreds above.
export function roundPrice(n: number) {
  const step = n < 1000 ? 10 : n < 10000 ? 50 : 100;
  return Math.max(step, Math.round(n / step) * step);
}

// Keeps the AI's used price from running too high next to the new price it named: never above
// 90% of new, and the middle price at most 1.5x the usual share for its type and condition.
// Only a ceiling: for an old model the AI names today's replacement as "new", so a floor would
// push old phones and cameras far above what they sell for. Too-high prices are scaled back as
// a set, so fast <= mid <= high stays true.
export function checkPrices(p: Prices & { newPrice?: number; category: string; condition: Condition }): Prices {
  const share = SHARE[p.category as Category]?.[p.condition];
  const prices = { priceFast: p.priceFast, priceMid: p.priceMid, priceHigh: p.priceHigh };
  if (!share || !p.newPrice || p.newPrice <= 0 || p.priceMid <= 0) return prices;

  const usual = p.newPrice * share;
  let mid = Math.min(p.priceMid, usual * 1.5, p.newPrice * 0.9);
  const scale = mid / p.priceMid;
  let fast = p.priceFast * scale;
  let high = Math.min(p.priceHigh * scale, p.newPrice * 0.9);
  mid = roundPrice(mid);
  fast = Math.min(roundPrice(fast), mid);
  high = Math.max(roundPrice(high), mid);
  return { priceFast: fast, priceMid: mid, priceHigh: high };
}
