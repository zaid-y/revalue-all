// Raw 16-bit PCM from a WAV file: the samples after the "data" chunk header. Bytes without a WAV header pass through.
export function pcmFromWav(wav: Buffer): Buffer {
  if (wav.subarray(0, 4).toString("ascii") !== "RIFF") return wav;
  const at = wav.indexOf("data", 12, "ascii");
  return at < 0 ? wav : wav.subarray(at + 8);
}
