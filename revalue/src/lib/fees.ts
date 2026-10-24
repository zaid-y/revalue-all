// Money rules for orders. No imports, so `npm test` can run it directly.

// ReValue's fee: 5% of the item price, taken from what the seller receives. The buyer pays the price only.
export const FEE_PERCENT = 5;

// Whole baht, rounded up so ReValue never undercharges by a fraction.
export function sellerFee(price: number) {
  return Math.ceil((price * FEE_PERCENT) / 100);
}

// What each side receives when an order ends. Older orders charged the buyer the fee on top
// (buyer_fee > 0): those sellers get the full price, so the fee is never taken twice.
// A refunded buyer gets back everything they paid.
export function payoutAmount(order: { amount: number; buyer_fee: number }, to: "seller" | "buyer") {
  if (to === "buyer") return order.amount + order.buyer_fee;
  return order.buyer_fee > 0 ? order.amount : order.amount - sellerFee(order.amount);
}

// Opn's bank codes are lowercase and mostly match the site's bank list; Kiatnakin is "kk" at Opn.
export function opnBankBrand(code: string) {
  return code === "KKP" ? "kk" : code.toLowerCase();
}
