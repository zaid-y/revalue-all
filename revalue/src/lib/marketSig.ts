import { createHmac, timingSafeEqual } from "node:crypto";

// Proof that a market price range came from our AI scan, so a seller can't post a made-up range to earn a
// "fair price" tag. shortcut: not tied to one photo, so a real scan's range could be reused on another listing;
// tie it to the photo's hash if that gets abused.
export function marketSig(low: number, high: number, key: string): string {
  return createHmac("sha256", key).update(`market:${low}:${high}`).digest("hex");
}

export function marketSigOk(low: number, high: number, sig: string, key: string): boolean {
  const want = Buffer.from(marketSig(low, high, key));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}
