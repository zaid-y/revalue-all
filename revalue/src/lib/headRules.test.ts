import assert from "node:assert/strict";
import test from "node:test";
import { checkBlock, checkCoins, checkProfile, checkRole } from "./headRules.ts";

test("coins: needs a whole non-zero amount and a reason, and never below the available balance", () => {
  assert.equal(checkCoins(500, "ชดเชยของเสีย", 0), null);
  assert.equal(checkCoins(-200, "แก้ยอดผิด", 200), null);
  assert.ok(checkCoins(-201, "แก้ยอดผิด", 200)); // would go below zero
  assert.ok(checkCoins(0, "เหตุผล", 100));
  assert.ok(checkCoins(1.5, "เหตุผล", 100));
  assert.ok(checkCoins(100, "", 100));
  assert.ok(checkCoins(100_001, "เหตุผล", 0));
});

test("profile: only known fields, cleaned and checked", () => {
  assert.deepEqual(checkProfile({ display_name: "  ซัยด์ ", verified: true }), { patch: { display_name: "ซัยด์", verified: true } });
  assert.deepEqual(checkProfile({ university: "" }), { patch: { university: null } });
  assert.ok("error" in checkProfile({ display_name: "" }));
  assert.ok("error" in checkProfile({ sales_count: -1 }));
  assert.ok("error" in checkProfile({ verified: "yes" }));
  assert.ok("error" in checkProfile({ role: "head" })); // unknown fields are ignored, leaving nothing to change
});

test("roles: not your own, never the last head", () => {
  assert.equal(checkRole({ actorId: "a", targetId: "b", current: null, next: "admin", heads: 1 }), null);
  assert.equal(checkRole({ actorId: "a", targetId: "b", current: "head", next: "admin", heads: 2 }), null);
  assert.ok(checkRole({ actorId: "a", targetId: "a", current: "head", next: null, heads: 2 }));
  assert.ok(checkRole({ actorId: "a", targetId: "b", current: "head", next: null, heads: 1 }));
  assert.ok(checkRole({ actorId: "a", targetId: "b", current: null, next: "owner", heads: 1 }));
});

test("block: needs a reason, not yourself, not a head", () => {
  assert.equal(checkBlock({ actorId: "a", targetId: "b", targetRole: null, blocked: true, reason: "โกงผู้ซื้อ" }), null);
  assert.ok(checkBlock({ actorId: "a", targetId: "a", targetRole: "head", blocked: true, reason: "ทดสอบ" }));
  assert.ok(checkBlock({ actorId: "a", targetId: "b", targetRole: "head", blocked: true, reason: "ทดสอบ" }));
  assert.ok(checkBlock({ actorId: "a", targetId: "b", targetRole: null, blocked: true, reason: "" }));
});
