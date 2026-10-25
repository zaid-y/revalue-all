import assert from "node:assert/strict";
import test from "node:test";
import {
  checkBankAccount,
  checkTopup,
  checkWithdraw,
  coinsForBaht,
  DECLINED_TEST_CARD,
  expiryValid,
  formatAccount,
  luhnValid,
  maskAccount,
  TOPUP,
  WITHDRAW,
  walletBalance,
  withdrawQuote,
  type WalletTx,
} from "./walletRules.ts";

const base = { ref: "X", createdAt: "2026-10-01T00:00:00Z" };
const topup = (id: string, coins: number, status: WalletTx["status"]): WalletTx => ({
  ...base,
  id,
  kind: "topup",
  status,
  coins,
  baht: coins,
  method: "promptpay",
});
const withdraw = (id: string, coins: number, status: WalletTx["status"]): WalletTx => ({
  ...base,
  id,
  kind: "withdraw",
  status,
  coins,
  fee: 10,
  baht: coins - 10,
  account: { bank: "KBANK", accountNumber: "1234567890", accountName: "ก ข" },
});

test("top-up turns baht into coins at the set rate", () => {
  assert.equal(coinsForBaht(500), 500);
  assert.equal(coinsForBaht(0), 0);
});

test("top-up amount limits", () => {
  assert.equal(checkTopup(TOPUP.minBaht), null);
  assert.equal(checkTopup(TOPUP.maxBaht), null);
  assert.match(checkTopup(TOPUP.minBaht - 1)!, /ขั้นต่ำ/);
  assert.match(checkTopup(TOPUP.maxBaht + 1)!, /สูงสุด/);
  assert.match(checkTopup(10.5)!, /จำนวนเต็ม/);
  assert.notEqual(checkTopup(NaN), null);
  assert.notEqual(checkTopup(0), null);
});

test("withdrawal fee and payout", () => {
  // 1.5% + 20: 500 → 7.5 rounds up to 8, plus 20.
  const q = withdrawQuote(500);
  assert.equal(q.fee, 28);
  assert.equal(q.net, 472);
  assert.equal(q.baht, 472);
  assert.equal(withdrawQuote(1000).fee, 35);
  assert.deepEqual(withdrawQuote(0), { coins: 0, fee: 0, net: 0, baht: 0 });
});

test("withdrawal limits and balance", () => {
  assert.equal(checkWithdraw(WITHDRAW.minCoins, 1000), null);
  assert.match(checkWithdraw(WITHDRAW.minCoins - 1, 1000)!, /ขั้นต่ำ/);
  assert.match(checkWithdraw(600, 500)!, /ไม่พอ/);
  assert.match(checkWithdraw(150.5, 1000)!, /จำนวนเต็ม/);
  assert.match(checkWithdraw(WITHDRAW.maxCoins + 1, 10 ** 9)!, /สูงสุด/);
});

test("balance holds pending withdrawals and returns rejected ones", () => {
  const txs = [
    topup("a", 1000, "approved"),
    topup("b", 300, "pending"), // slip not checked yet: not spendable
    topup("c", 200, "rejected"),
    withdraw("d", 400, "pending"), // held
    withdraw("e", 100, "approved"),
    withdraw("f", 250, "rejected"), // given back
  ];
  assert.deepEqual(walletBalance(txs), { available: 500, pendingIn: 300, pendingOut: 400 });
  assert.deepEqual(walletBalance([]), { available: 0, pendingIn: 0, pendingOut: 0 });
});

test("staff adjustments add or remove coins (same rule as the wallet_balances view)", () => {
  const adjust = (id: string, coins: number) =>
    ({ id, ref: id, kind: "adjust", status: "approved", coins, reason: "ทดสอบ", createdAt: "2026-10-23T00:00:00Z" }) as const;
  const txs = [topup("a", 1000, "approved"), adjust("b", 50), adjust("c", -200)];
  assert.deepEqual(walletBalance(txs), { available: 850, pendingIn: 0, pendingOut: 0 });
});

test("buying with coins takes them out; a refunded purchase gives them back (same rule as the view)", () => {
  const buy = (id: string, coins: number, status: "approved" | "rejected") =>
    ({ id, ref: id, kind: "purchase", status, coins, reason: "สินค้า", createdAt: "2026-10-24T00:00:00Z" }) as const;
  const txs = [topup("a", 1000, "approved"), buy("b", 525, "approved"), buy("c", 105, "rejected")];
  assert.deepEqual(walletBalance(txs), { available: 475, pendingIn: 0, pendingOut: 0 });
});

test("bank account form", () => {
  const ok = { bank: "SCB", accountNumber: "123-4-56789-0", accountName: "สมชาย ใจดี" };
  assert.deepEqual(checkBankAccount(ok), {});
  assert.ok(checkBankAccount({ ...ok, bank: "" }).bank);
  assert.ok(checkBankAccount({ ...ok, accountNumber: "12345" }).accountNumber);
  assert.ok(checkBankAccount({ ...ok, accountNumber: "12345678ab" }).accountNumber);
  assert.ok(checkBankAccount({ ...ok, accountName: "สมชาย" }).accountName);
  assert.ok(checkBankAccount({ ...ok, accountName: "สมชาย 2" }).accountName);
  assert.deepEqual(checkBankAccount({ ...ok, accountNumber: "020123456789" }), {}); // 12-digit (e.g. GSB)
});

test("account number display", () => {
  assert.equal(formatAccount("1234567890"), "123-4-56789-0");
  assert.equal(formatAccount("020123456789"), "020123456789");
  assert.equal(maskAccount("123-4-56789-0"), "•••• 7890");
});

test("simulated card checks", () => {
  assert.ok(luhnValid("4242 4242 4242 4242"));
  assert.ok(luhnValid(DECLINED_TEST_CARD));
  assert.ok(!luhnValid("4242 4242 4242 4241"));
  assert.ok(!luhnValid("1234"));
  const now = new Date(2026, 9, 23); // October 2026
  assert.ok(expiryValid("10/26", now));
  assert.ok(expiryValid("01/30", now));
  assert.ok(!expiryValid("09/26", now));
  assert.ok(!expiryValid("13/27", now));
  assert.ok(!expiryValid("1027", now));
});
