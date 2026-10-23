import assert from "node:assert/strict";
import { test } from "node:test";
import { buyerFee, opnBankBrand, payoutAmount } from "./fees.ts";

test("buyer fee is 5%, rounded up to whole baht", () => {
  assert.equal(buyerFee(500), 25);
  assert.equal(buyerFee(450), 23); // 22.5 → 23
  assert.equal(buyerFee(20), 1);
});

test("seller gets the item price; a refunded buyer gets the fee back too", () => {
  const order = { amount: 500, buyer_fee: 25 };
  assert.equal(payoutAmount(order, "seller"), 500);
  assert.equal(payoutAmount(order, "buyer"), 525);
});

test("bank codes map to Opn brands", () => {
  assert.equal(opnBankBrand("KBANK"), "kbank");
  assert.equal(opnBankBrand("TTB"), "ttb");
  assert.equal(opnBankBrand("KKP"), "kk");
});
