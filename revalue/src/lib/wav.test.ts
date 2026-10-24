import assert from "node:assert/strict";
import test from "node:test";
import { pcmToWav } from "./wav.ts";

test("wraps PCM in a valid 44-byte WAV header", () => {
  const wav = pcmToWav(Buffer.alloc(480), 24000);
  assert.equal(wav.length, 44 + 480);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt32LE(40), 480);
});
