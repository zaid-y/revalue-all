import assert from "node:assert/strict";
import test from "node:test";
import { quotaWaitMs } from "./quota.ts";

test("quota wait: an hour for a daily limit, the stated seconds for a per-minute one", () => {
  assert.equal(quotaWaitMs("quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier"), 3_600_000);
  assert.equal(quotaWaitMs("Please retry in 36.95431323s."), 37_000);
  assert.equal(quotaWaitMs('"retryDelay": "36s"'), 36_000);
  assert.equal(quotaWaitMs(String.raw`\"retryDelay\": \"12s\"`), 12_000); // as it appears inside the SDK's nested JSON
  assert.equal(quotaWaitMs("something else"), 60_000);
});
