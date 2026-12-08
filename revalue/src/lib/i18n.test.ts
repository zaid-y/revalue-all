import { test } from "node:test";
import assert from "node:assert/strict";
import { makeTranslator } from "./i18n/translate.ts";

const t = makeTranslator({
  "ลงขาย": "Sell",
  "ใส่ได้สูงสุด {} รูป": "Up to {} photos",
  "หมวด: {}": "Category: {}",
  "แฟชั่น": "Fashion",
  "{} บาท": "{} baht",
  "{} · ReValue": "{} · ReValue",
});

test("text that would come back unchanged is left alone", () => {
  // Writing the same text again counts as a change, and English mode would loop on it forever.
  assert.equal(t("หูฟังไร้สาย สภาพดี · ReValue"), null);
});

test("exact text keeps its surrounding spaces", () => {
  assert.equal(t("  ลงขาย "), "  Sell ");
});

test("patterns fill values back in, translating known ones", () => {
  assert.equal(t("ใส่ได้สูงสุด 6 รูป"), "Up to 6 photos");
  assert.equal(t("หมวด: แฟชั่น"), "Category: Fashion");
  assert.equal(t("1,200 บาท"), "1,200 baht");
});

test("non-Thai and unknown text is left alone", () => {
  assert.equal(t("ReValue"), null);
  assert.equal(t("ข้อความที่ไม่มีในพจนานุกรม"), null);
});

test("a filled-in value keeps its spaces", () => {
  const t2 = makeTranslator({ "{} บาท{}": "{} baht{}", "ราคาเหมาะสม": "Fair price" });
  assert.equal(t2("800 บาท ราคาเหมาะสม"), "800 baht Fair price");
});

test("Thai dates become English dates", () => {
  assert.equal(t("23 ต.ค. 2569"), "23 Oct 2026");
});

test("a list of known values inside a sentence is translated part by part", () => {
  const t3 = makeTranslator({ "ขาย{} มือสอง": "Second-hand {}", "แฟชั่น": "Fashion", "หนังสือ": "Books" });
  assert.equal(t3("ขายแฟชั่น · หนังสือ มือสอง"), "Second-hand Fashion · Books");
});
