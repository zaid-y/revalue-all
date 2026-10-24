import assert from "node:assert/strict";
import test from "node:test";
import { checkPrices, roundPrice } from "./pricing.ts";

const laptop = { category: "คอมพิวเตอร์และไอที", condition: "ดี" as const, newPrice: 30000 };

test("a sensible AI price is kept (only rounded)", () => {
  // Usual: 30,000 x 45% = 13,500. 12,000 is inside 0.6x-1.5x of that.
  assert.deepEqual(checkPrices({ ...laptop, priceFast: 10000, priceMid: 12000, priceHigh: 14000 }), { priceFast: 10000, priceMid: 12000, priceHigh: 14000 });
});

test("a wild guess is pulled back, keeping the spread", () => {
  // 25,000 for a used laptop that costs 30,000 new is too high: capped at 1.5 x 13,500 = 20,250 → 20,300.
  const p = checkPrices({ ...laptop, priceFast: 22000, priceMid: 25000, priceHigh: 28000 });
  assert.equal(p.priceMid, 20300);
  assert.ok(p.priceFast < p.priceMid && p.priceMid < p.priceHigh && p.priceHigh <= 27000);
});

test("never above 90% of the new price", () => {
  const p = checkPrices({ category: "เสื้อผ้าและแฟชั่น", condition: "ดีมาก", newPrice: 1000, priceFast: 900, priceMid: 1200, priceHigh: 1500 });
  assert.ok(p.priceHigh <= 900, `high ${p.priceHigh}`);
  assert.ok(p.priceFast <= p.priceMid && p.priceMid <= p.priceHigh);
});

test("a low price is left alone: an old model can be worth far less than today's new one", () => {
  // An old iPhone named against today's ฿22,900 model: ฿2,500 is right, not a mistake.
  assert.equal(checkPrices({ category: "โทรศัพท์และแท็บเล็ต", condition: "ดี", newPrice: 22900, priceFast: 2000, priceMid: 2500, priceHigh: 3000 }).priceMid, 2500);
});

test("collectibles, jewelry and unknown new prices keep the AI price", () => {
  const ai = { priceFast: 5000, priceMid: 8000, priceHigh: 12000 };
  assert.deepEqual(checkPrices({ ...ai, category: "ของสะสมและของวินเทจ", condition: "ดี", newPrice: 1000 }), ai);
  assert.deepEqual(checkPrices({ ...ai, category: "คอมพิวเตอร์และไอที", condition: "ดี", newPrice: 0 }), ai);
});

test("prices round to readable steps", () => {
  assert.deepEqual([roundPrice(347), roundPrice(2380), roundPrice(13460), roundPrice(2)], [350, 2400, 13500, 10]);
});
