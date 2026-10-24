import assert from "node:assert/strict";
import test from "node:test";
import { fromBox2d } from "./box.ts";

test("converts Gemini [ymin, xmin, ymax, xmax] 0-1000 to fractions", () => {
  assert.deepEqual(fromBox2d([0, 479, 323, 1000]), { x: 0.479, y: 0, w: 0.521, h: 0.323 });
});

test("tolerates swapped corners", () => {
  assert.deepEqual(fromBox2d([500, 600, 100, 200]), { x: 0.2, y: 0.1, w: 0.4, h: 0.4 });
});
