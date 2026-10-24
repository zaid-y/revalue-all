import assert from "node:assert/strict";
import test from "node:test";
import { listingFlags, orderFlags, withdrawFlags } from "./agentChecks.ts";

const now = Date.parse("2026-10-24T12:00:00Z");
const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();

test("listing: scam-cheap price and off-platform contact are flagged, a fair one is not", () => {
  const fair = { title: "พัดลม", description: "ใช้ได้ปกติ", price: 300, market_low: 250, market_high: 350 };
  assert.deepEqual(listingFlags(fair), []);
  assert.deepEqual(listingFlags({ ...fair, price: 100 }), ["ราคาต่ำกว่าตลาดเกินครึ่ง"]);
  assert.deepEqual(listingFlags({ ...fair, description: "สนใจแอดไลน์ แล้วโอนก่อนนะ" }), ["ชวนติดต่อหรือโอนเงินนอกระบบ"]);
  assert.deepEqual(listingFlags({ ...fair, description: "โทร 0812345678" }), ["ชวนติดต่อหรือโอนเงินนอกระบบ"]);
});

test("withdraw: over balance, several pending and old requests are flagged", () => {
  assert.deepEqual(withdrawFlags({ coins: 100, created_at: ago(1) }, 50, 1, now), []);
  assert.deepEqual(withdrawFlags({ coins: 100, created_at: ago(30) }, -20, 2, now), ["ขอถอนเกินยอดคงเหลือ", "มีคำขอถอนค้าง 2 รายการ", "รอเกิน 24 ชม."]);
});

test("orders: stuck states are flagged, healthy ones are not", () => {
  const base = { created_at: ago(1), paid_at: null, release_after: null, payout_status: null };
  assert.deepEqual(orderFlags({ ...base, status: "awaiting_payment", created_at: ago(0.1) }, now), []);
  assert.equal(orderFlags({ ...base, status: "awaiting_payment" }, now).length, 1);
  assert.equal(orderFlags({ ...base, status: "held", paid_at: ago(80) }, now).length, 1);
  assert.equal(orderFlags({ ...base, status: "shipped", release_after: ago(1) }, now).length, 1);
  assert.deepEqual(orderFlags({ ...base, status: "released", payout_status: "paid" }, now), []);
});
