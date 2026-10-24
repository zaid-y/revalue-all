import assert from "node:assert/strict";
import { test } from "node:test";
import { opnBankBrand, payoutAmount, sellerFee } from "./fees.ts";
test("fee is 5% of the price, rounded up to whole baht", () => {
  assert.equal(sellerFee(500), 25);
  assert.equal(sellerFee(450), 23); // 22.5 → 23
  assert.equal(sellerFee(20), 1);
});

test("new orders: buyer pays the price, seller gets the price minus 5%, a refund returns the price", () => {
  const order = { amount: 500, buyer_fee: 0 };
  assert.equal(payoutAmount(order, "seller"), 475);
  assert.equal(payoutAmount(order, "buyer"), 500);
});

test("older orders where the buyer already paid the fee: never charged twice", () => {
  const order = { amount: 500, buyer_fee: 25 };
  assert.equal(payoutAmount(order, "seller"), 500);
  assert.equal(payoutAmount(order, "buyer"), 525);
});


test("bank codes map to Opn brands", () => {
  assert.equal(opnBankBrand("KBANK"), "kbank");
  assert.equal(opnBankBrand("TTB"), "ttb");
  assert.equal(opnBankBrand("KKP"), "kk");
});
