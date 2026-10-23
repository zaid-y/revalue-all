import assert from "node:assert/strict";
import test from "node:test";
import { safeNext } from "./safeRedirect.ts";

test("keeps paths on this site", () => {
  assert.equal(safeNext("/sell"), "/sell");
  assert.equal(safeNext("/product/abc?x=1"), "/product/abc?x=1");
});

test("rejects anything that could leave the site", () => {
  for (const bad of [null, undefined, "", "https://evil.com", "//evil.com", "/\\evil.com", "evil.com"]) {
    assert.equal(safeNext(bad), "/");
  }
});
