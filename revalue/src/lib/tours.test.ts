import { test } from "node:test";
import assert from "node:assert/strict";
import { tourFor } from "./tours.ts";

test("tours: one guide per main page, none elsewhere", () => {
  assert.equal(tourFor("/")?.id, "home");
  assert.equal(tourFor("/product/abc")?.id, "product");
  assert.equal(tourFor("/wallet")?.id, "wallet");
  assert.equal(tourFor("/wallet/topup"), null);
  assert.equal(tourFor("/settings"), null);
});

test("tours: every step has text, and titles are unique within a guide", () => {
  for (const path of ["/", "/sell", "/product/x", "/chat", "/seller", "/wallet"]) {
    const t = tourFor(path)!;
    assert.ok(t.steps.length > 0);
    assert.equal(new Set(t.steps.map((s) => s.title)).size, t.steps.length);
    for (const s of t.steps) assert.ok(s.title && s.body);
  }
});
