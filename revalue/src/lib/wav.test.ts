import { test } from "node:test";
import assert from "node:assert/strict";
import { pcmFromWav } from "./wav.ts";

test("WAV header is stripped, raw PCM passes through", () => {
  const pcm = Buffer.from([1, 2, 3, 4]);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcm.length, 40);
  assert.deepEqual(pcmFromWav(Buffer.concat([header, pcm])), pcm);
  assert.deepEqual(pcmFromWav(pcm), pcm);
});
