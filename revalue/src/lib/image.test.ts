import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBox } from "./image.ts";

test("pads and keeps a normal box inside the image", () => {
  const b = normalizeBox({ x: 0.2, y: 0.3, w: 0.4, h: 0.4 });
  assert.ok(Math.abs(b.x - 0.14) < 1e-9 && Math.abs(b.y - 0.24) < 1e-9);
  assert.ok(Math.abs(b.w - 0.52) < 1e-9 && Math.abs(b.h - 0.52) < 1e-9);
});

test("clamps boxes that spill past the edges", () => {
  const b = normalizeBox({ x: 0.9, y: -0.2, w: 0.5, h: 0.5 });
  assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1 + 1e-9 && b.y + b.h <= 1 + 1e-9);
});

test("falls back to the whole image for missing or broken boxes", () => {
  for (const bad of [undefined, { x: 0, y: 0, w: 0, h: 0 }, { x: NaN, y: 0, w: 1, h: 1 }]) {
    assert.deepEqual(normalizeBox(bad), { x: 0, y: 0, w: 1, h: 1 });
  }
});
