// Coin wallet rules in one place so the team can tune them. Test mode only: no real money moves.
// No imports, so `npm test` can run it directly.

// Shown everywhere the unit appears. Change here to rename it across the site.
export const COIN = "คอยน์";

// Top-up and cash-out use the same rate; the withdrawal fee covers transfer costs.
export const COINS_PER_BAHT = 1;

export const TOPUP = {
  minBaht: 20,
  maxBaht: 50_000,
  presets: [100, 300, 500, 1000],
};

export const WITHDRAW = {
  minCoins: 100,
  maxCoins: 50_000,
  // No withdrawal fee for now: ReValue earns from the 5% seller fee only.
  feeCoins: 0, // flat part of the fee, per withdrawal
  feePercent: 0, // plus this % of the amount, rounded up
  payoutDays: "1–2 วันทำการ",
};

// Slip check: how many working hours staff aim to review within.
export const SLIP_REVIEW = "ภายใน 24 ชั่วโมง";

export type TxStatus = "pending" | "approved" | "rejected";
export type TopupMethod = "promptpay" | "card" | "slip";
export type BankAccount = { bank: string; accountNumber: string; accountName: string };

type TxBase = {
  id: string;
  ref: string; // short code people can quote to support
  status: TxStatus;
  coins: number;
  createdAt: string;
  decidedAt?: string;
  reason?: string; // why staff rejected it
  ownerName?: string; // sample requests from other people (admin demo); absent = this account
};
export type TopupTx = TxBase & { kind: "topup"; baht: number; method: TopupMethod; cardLast4?: string; slip?: string };
export type WithdrawTx = TxBase & { kind: "withdraw"; fee: number; baht: number; account: BankAccount };
// Staff correction or bonus: `coins` is signed (+ adds, − removes) and always comes with a reason.
export type AdjustTx = TxBase & { kind: "adjust"; status: "approved"; reason: string };
// Paying for an order with coins; `reason` holds the item title. Rejected = refunded (coins back).
export type PurchaseTx = TxBase & { kind: "purchase"; reason: string };
export type WalletTx = TopupTx | WithdrawTx | AdjustTx | PurchaseTx;
// Rows that go through staff review (adjustments are already final).
export type RequestTx = TopupTx | WithdrawTx;

export const METHOD_LABEL: Record<TopupMethod, string> = {
  promptpay: "QR PromptPay",
  card: "บัตรเครดิต/เดบิต",
  slip: "โอนแล้วแนบสลิป",
};

export const BANKS = [
  { code: "KBANK", name: "กสิกรไทย" },
  { code: "SCB", name: "ไทยพาณิชย์" },
  { code: "KTB", name: "กรุงไทย" },
  { code: "BBL", name: "กรุงเทพ" },
  { code: "BAY", name: "กรุงศรีอยุธยา" },
  { code: "TTB", name: "ทหารไทยธนชาต (ttb)" },
  { code: "GSB", name: "ออมสิน" },
  { code: "BAAC", name: "ธ.ก.ส." },
  { code: "GHB", name: "อาคารสงเคราะห์" },
  { code: "UOB", name: "ยูโอบี" },
  { code: "CIMB", name: "ซีไอเอ็มบี ไทย" },
  { code: "KKP", name: "เกียรตินาคินภัทร" },
  { code: "LHB", name: "แลนด์ แอนด์ เฮ้าส์" },
  { code: "TISCO", name: "ทิสโก้" },
  { code: "IBANK", name: "อิสลามแห่งประเทศไทย" },
];

export const bankName = (code: string) => BANKS.find((b) => b.code === code)?.name ?? code;

export const formatCoins = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 0 });
export const formatMoney = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function coinsForBaht(baht: number) {
  return Math.floor(baht * COINS_PER_BAHT);
}

// What a withdrawal of `coins` costs and pays out. Cash is rounded down to the satang.
export function withdrawQuote(coins: number) {
  const fee = coins > 0 ? WITHDRAW.feeCoins + Math.ceil((coins * WITHDRAW.feePercent) / 100) : 0;
  const net = Math.max(0, coins - fee);
  return { coins, fee, net, baht: Math.floor((net / COINS_PER_BAHT) * 100) / 100 };
}

// Coins the user can spend or withdraw now, plus what is waiting on staff.
// Pending withdrawals are held (already taken out); rejected ones give the coins back.
export function walletBalance(txs: WalletTx[]) {
  let available = 0;
  let pendingIn = 0;
  let pendingOut = 0;
  for (const tx of txs) {
    if (tx.kind === "adjust") {
      available += tx.coins;
    } else if (tx.kind === "purchase") {
      if (tx.status !== "rejected") available -= tx.coins;
    } else if (tx.kind === "topup") {
      if (tx.status === "approved") available += tx.coins;
      else if (tx.status === "pending") pendingIn += tx.coins;
    } else if (tx.status !== "rejected") {
      available -= tx.coins;
      if (tx.status === "pending") pendingOut += tx.coins;
    }
  }
  return { available, pendingIn, pendingOut };
}

// Each check returns a Thai message for the person, or null when the value is fine.

export function checkTopup(baht: number): string | null {
  if (!Number.isFinite(baht) || baht <= 0) return "ใส่จำนวนเงินที่จะเติม";
  if (!Number.isInteger(baht)) return "เติมได้เป็นจำนวนเต็มบาท";
  if (baht < TOPUP.minBaht) return `เติมขั้นต่ำ ${formatMoney(TOPUP.minBaht)} บาท`;
  if (baht > TOPUP.maxBaht) return `เติมได้สูงสุดครั้งละ ${formatMoney(TOPUP.maxBaht)} บาท`;
  return null;
}

export function checkWithdraw(coins: number, available: number): string | null {
  if (!Number.isFinite(coins) || coins <= 0) return `ใส่จำนวน${COIN}ที่จะถอน`;
  if (!Number.isInteger(coins)) return `ถอนได้เป็นจำนวนเต็ม${COIN}`;
  if (coins < WITHDRAW.minCoins) return `ถอนขั้นต่ำ ${formatCoins(WITHDRAW.minCoins)} ${COIN}`;
  if (coins > WITHDRAW.maxCoins) return `ถอนได้สูงสุดครั้งละ ${formatCoins(WITHDRAW.maxCoins)} ${COIN}`;
  if (coins > available) return `${COIN}ไม่พอ ใช้ได้ ${formatCoins(available)} ${COIN}`;
  return null;
}

export const digitsOnly = (s: string) => s.replace(/\D/g, "");

export function checkBankAccount(a: BankAccount): Partial<Record<keyof BankAccount, string>> {
  const errors: Partial<Record<keyof BankAccount, string>> = {};
  if (!BANKS.some((b) => b.code === a.bank)) errors.bank = "เลือกธนาคาร";
  const digits = digitsOnly(a.accountNumber);
  if (!digits) errors.accountNumber = "ใส่เลขที่บัญชี";
  else if (/[^\d\s-]/.test(a.accountNumber)) errors.accountNumber = "ใส่ได้เฉพาะตัวเลข";
  else if (digits.length < 10 || digits.length > 12) errors.accountNumber = "เลขที่บัญชีต้องมี 10–12 หลัก";
  const name = a.accountName.trim().replace(/\s+/g, " ");
  if (!name) errors.accountName = "ใส่ชื่อ-นามสกุลเจ้าของบัญชี";
  else if (/\d/.test(name)) errors.accountName = "ชื่อต้องไม่มีตัวเลข";
  else if (!name.includes(" ")) errors.accountName = "ใส่ทั้งชื่อและนามสกุล เว้นวรรคระหว่างกัน";
  return errors;
}

// 1234567890 → 123-4-56789-0 (the usual Thai 10-digit layout); other lengths stay as digits.
export function formatAccount(num: string) {
  const d = digitsOnly(num);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 4)}-${d.slice(4, 9)}-${d.slice(9)}` : d;
}

export const maskAccount = (num: string) => `•••• ${digitsOnly(num).slice(-4)}`;

// Card checks for the simulated card form. The card number is never stored.
export function luhnValid(num: string) {
  const d = digitsOnly(num);
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

// "MM/YY" that hasn't passed yet (a card works through the end of its month).
export function expiryValid(mmYY: string, now: Date) {
  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(mmYY.trim());
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

// Test cards, like a payment provider's test mode: this one is always declined.
export const DECLINED_TEST_CARD = "4000000000000002";
