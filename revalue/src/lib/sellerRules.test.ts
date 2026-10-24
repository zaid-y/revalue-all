import assert from "node:assert/strict";
import { test } from "node:test";
import { BANK_SWIFT, checkKyc, checkPayoutInfo, formatThaiId, maskThaiId, namesMatch, needsAction, ratingSummary, sellerLevel, sellerSummary, thaiIdValid, type SellerOrder } from "./sellerRules.ts";

const order = (id: string, fields: Partial<SellerOrder>): SellerOrder => ({
  id,
  listing_id: `l-${id}`,
  seller_id: "s",
  buyer_id: "b",
  title: id,
  amount: 100,
  status: "held",
  created_at: "2026-10-20T00:00:00Z",
  ...fields,
});

test("seller summary: sold = transferred + still transferring", () => {
  const s = sellerSummary([
    order("a", { status: "released", amount: 500, payout_to: "seller", payout_status: "paid", payout_amount: 500, released_at: "2026-10-21T00:00:00Z" }),
    order("b", { status: "released", amount: 300, payout_to: "seller", payout_status: "queued", payout_amount: 300, released_at: "2026-10-22T00:00:00Z" }),
    order("c", { status: "released", amount: 200, payout_to: "seller", payout_status: "waiting_account", payout_amount: 200 }),
    order("d", { status: "held", amount: 150 }),
    order("e", { status: "shipped", amount: 250 }),
    order("f", { status: "dispute", amount: 90 }),
    order("g", { status: "refunded", amount: 999 }),
    order("h", { status: "awaiting_payment", amount: 999 }),
    order("i", { status: "cancelled", amount: 999 }),
  ]);
  assert.equal(s.soldCount, 3);
  assert.equal(s.soldTotal, 1000);
  assert.equal(s.paidOut, 500);
  assert.equal(s.transferring, 500);
  assert.equal(s.pendingCount, 3);
  assert.equal(s.pendingTotal, 490);
  assert.equal(s.balanced, true);
  assert.deepEqual(
    s.payouts.map((o) => o.id),
    ["b", "a", "c"],
  );
});

test("seller summary with no orders is all zero and balanced", () => {
  const s = sellerSummary([]);
  assert.equal(s.soldTotal + s.paidOut + s.transferring + s.pendingTotal, 0);
  assert.equal(s.balanced, true);
});

test("rating summary: average to one decimal, counts per star, ignores bad values", () => {
  const r = ratingSummary([5, 5, 4, 3, 0, 9]);
  assert.equal(r.count, 4);
  assert.equal(r.average, 4.3);
  assert.deepEqual(r.byStar, [0, 0, 1, 1, 2]);
  assert.equal(ratingSummary([]).average, 0);
});

test("Thai ID: checksum, formatting and masking", () => {
  assert.equal(thaiIdValid("1103702071838"), true);
  assert.equal(thaiIdValid("1-1037-02071-83-8"), true);
  assert.equal(thaiIdValid("1103702071839"), false);
  assert.equal(thaiIdValid("123"), false);
  assert.equal(formatThaiId("1103702071838"), "1-1037-02071-83-8");
  assert.equal(maskThaiId("1103702071838"), "x-xxxx-xxxxx-83-8");
});

test("identity form: every field is checked", () => {
  const ok = { fullName: "สมชาย ใจดี", idNumber: "1103702071838", idPhoto: "data:x", selfie: "data:y", consent: true };
  assert.deepEqual(checkKyc(ok), {});
  const bad = checkKyc({ fullName: "สมชาย", idNumber: "1103702071839", idPhoto: null, selfie: null, consent: false });
  assert.deepEqual(Object.keys(bad).sort(), ["consent", "fullName", "idNumber", "idPhoto", "selfie"]);
});

test("needsAction: only the side whose turn it is", () => {
  const paid = order("a", { status: "held", seller_id: "s", buyer_id: "b" });
  const sent = order("b", { status: "shipped", seller_id: "s", buyer_id: "b" });
  assert.equal(needsAction(paid, "s"), true); // seller must ship
  assert.equal(needsAction(paid, "b"), false);
  assert.equal(needsAction(sent, "b"), true); // buyer must confirm
  assert.equal(needsAction(sent, "s"), false);
  for (const status of ["awaiting_payment", "released", "dispute", "refunded", "cancelled"] as const) {
    assert.equal(needsAction(order("c", { status, seller_id: "s", buyer_id: "b" }), "s") || needsAction(order("c", { status, seller_id: "s", buyer_id: "b" }), "b"), false);
  }
});

test("seller level grows with completed sales", () => {
  assert.equal(sellerLevel(0), "ผู้ขายใหม่");
  assert.equal(sellerLevel(1), "บรอนซ์");
  assert.equal(sellerLevel(5), "ซิลเวอร์");
  assert.equal(sellerLevel(20), "โกลด์");
});

test("payout info: every field is required and checked", () => {
  const ok = {
    email: "seller@example.com",
    firstName: "สมชาย",
    lastName: "ใจดี",
    bankCode: "KBANK",
    accountNumber: "123-4-56789-0",
    nationality: "ไทย",
    swift: BANK_SWIFT.KBANK,
    street: "99 ถนนตัวอย่าง ตำบลตัวอย่าง",
    city: "เมือง",
    province: "ชลบุรี",
    postCode: "20000",
  };
  assert.deepEqual(checkPayoutInfo(ok), {});
  const bad = checkPayoutInfo({ ...ok, email: "x", firstName: "a1", accountNumber: "123", swift: "KBANK", postCode: "2000", street: "", city: "", province: "", nationality: "", lastName: "", bankCode: "" });
  assert.equal(Object.keys(bad).length, 11);
  assert.deepEqual(checkPayoutInfo({ ...ok, swift: "kasithbkxxx" }), {});
});

test("payout name must match the verified name, ignoring titles, spaces and case", () => {
  assert.equal(namesMatch("สมชาย ใจดี", "นาย สมชาย  ใจดี"), true);
  assert.equal(namesMatch("สมหญิง ใจดี", "นางสาวสมหญิง ใจดี"), true);
  assert.equal(namesMatch("Somchai Jaidee", "MR. SOMCHAI JAIDEE"), true);
  assert.equal(namesMatch("สมชาย ใจดี", "สมศักดิ์ ใจดี"), false);
  // Can't compare Thai with English, or with nothing: leave it to the server.
  assert.equal(namesMatch("สมชาย ใจดี", "Somchai Jaidee"), null);
  assert.equal(namesMatch("", "สมชาย ใจดี"), null);
});
