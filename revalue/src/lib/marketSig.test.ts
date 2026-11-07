import { test } from "node:test";
import assert from "node:assert/strict";
import { marketSig, marketSigOk } from "./marketSig.ts";

test("only the scanned price range passes", () => {
  const sig = marketSig(300, 500, "key");
  assert.equal(marketSigOk(300, 500, sig, "key"), true);
  assert.equal(marketSigOk(300, 5000, sig, "key"), false);
  assert.equal(marketSigOk(300, 500, sig, "other"), false);
  assert.equal(marketSigOk(300, 500, "", "key"), false);
});
