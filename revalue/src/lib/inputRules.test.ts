import assert from "node:assert/strict";
import { test } from "node:test";
import { amountInput, nameInput, onlyDigits, swiftInput, trackingInput } from "./inputRules.ts";

test("number fields keep digits only", () => {
  assert.equal(onlyDigits("12a3-4.5e6"), "123456");
  assert.equal(onlyDigits("123-4-56789-0", 15), "1234567890");
  assert.equal(onlyDigits("1234567", 5), "12345");
});

test("amounts drop leading zeros but keep a single 0", () => {
  assert.equal(amountInput("00250"), "250");
  assert.equal(amountInput("0"), "0");
  assert.equal(amountInput("1e5"), "15");
  assert.equal(amountInput("1234567"), "123456");
});

test("names drop Arabic and Thai digits", () => {
  assert.equal(nameInput("สมชาย 123 ใจดี"), "สมชาย  ใจดี");
  assert.equal(nameInput("John Smith๒"), "John Smith");
});

test("tracking and SWIFT are capital letters and digits", () => {
  assert.equal(trackingInput("th 1234-567 a"), "TH1234567A");
  assert.equal(swiftInput("kasi thbk xxx"), "KASITHBKXXX");
});
