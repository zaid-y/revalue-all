// Money rules for orders. No imports, so `npm test` can run it directly.

// Buyer protection fee: paid by the buyer on top of the item price, kept by ReValue.
export const BUYER_FEE_PERCENT = 5;

// Whole baht, rounded up so ReValue never undercharges by a fraction.
export function buyerFee(price: number) {
  return Math.ceil((price * BUYER_FEE_PERCENT) / 100);
}

// What each side receives when an order ends: the seller gets the item price on release;
// a refunded buyer gets back everything they paid, fee included.
export function payoutAmount(order: { amount: number; buyer_fee: number }, to: "seller" | "buyer") {
  return to === "seller" ? order.amount : order.amount + order.buyer_fee;
}

// Opn's bank codes are lowercase and mostly match the site's bank list; Kiatnakin is "kk" at Opn.
export function opnBankBrand(code: string) {
  return code === "KKP" ? "kk" : code.toLowerCase();
}
