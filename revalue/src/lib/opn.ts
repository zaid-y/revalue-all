import "server-only";
import omise from "omise";

// Opn Payments (formerly Omise). Phase 1 runs on TEST keys only: no real money moves.
let client: ReturnType<typeof omise> | null = null;

export function getOpn() {
  const publicKey = process.env.OPN_PUBLIC_KEY;
  const secretKey = process.env.OPN_SECRET_KEY;
  if (!publicKey || !secretKey) return null;
  if (!secretKey.startsWith("skey_test_")) {
    // Guard: holding buyers' money for someone else needs a licensed escrow/payment partner.
    throw new Error("ReValue phase 1 accepts Opn TEST keys only (skey_test_…)");
  }
  client ??= omise({ publicKey, secretKey });
  return client;
}

export function promptPayQr(charge: { source?: { scannable_code?: { image?: { download_uri?: string } } } }) {
  return charge.source?.scannable_code?.image?.download_uri ?? null;
}
