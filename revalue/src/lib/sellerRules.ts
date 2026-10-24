// Seller shop rules: money summary, ratings and identity checks.
// No imports, so `npm test` can run it directly.

export type OrderStatus = "awaiting_payment" | "held" | "shipped" | "released" | "dispute" | "refunded" | "cancelled";
export type PayoutStatus = "waiting_account" | "queued" | "paid" | "failed";

export type SellerOrder = {
  id: string;
  listing_id: string;
  seller_id: string;
  buyer_id: string;
  title: string;
  amount: number;
  status: OrderStatus;
  created_at: string;
  shipped_at?: string | null;
  released_at?: string | null;
  tracking_number?: string | null;
  payout_to?: "seller" | "buyer" | null;
  payout_status?: PayoutStatus | null;
  payout_amount?: number | null;
};

// Paid by the buyer, not finished yet: the money is held by ReValue.
export const PENDING: OrderStatus[] = ["held", "shipped", "dispute"];

const sellerGets = (o: SellerOrder) => (o.payout_to === "seller" && o.payout_amount != null ? o.payout_amount : o.amount);

// The order is waiting on this person: the seller ships a paid order, the buyer confirms a shipped one.
export const needsAction = (o: SellerOrder, me: string) => (o.seller_id === me && o.status === "held") || (o.buyer_id === me && o.status === "shipped");

export type SellerSummary = {
  soldCount: number;
  soldTotal: number; // every released sale
  paidOut: number; // already in the seller's bank account
  transferring: number; // released, transfer queued, waiting for an account, or retrying
  pendingCount: number;
  pendingTotal: number; // paid by buyers, still held
  balanced: boolean; // soldTotal === paidOut + transferring
  payouts: SellerOrder[]; // transfer history, newest first
};

// Everything on the shop's money panel comes from the seller's orders, so the numbers
// always add up: sold = transferred + still transferring.
export function sellerSummary(orders: SellerOrder[]): SellerSummary {
  const released = orders.filter((o) => o.status === "released");
  const pending = orders.filter((o) => PENDING.includes(o.status));
  const soldTotal = released.reduce((s, o) => s + sellerGets(o), 0);
  const paidOut = released.filter((o) => o.payout_status === "paid").reduce((s, o) => s + sellerGets(o), 0);
  const transferring = released.filter((o) => o.payout_status !== "paid").reduce((s, o) => s + sellerGets(o), 0);
  const time = (o: SellerOrder) => new Date(o.released_at ?? o.created_at).getTime();
  return {
    soldCount: released.length,
    soldTotal,
    paidOut,
    transferring,
    pendingCount: pending.length,
    pendingTotal: pending.reduce((s, o) => s + o.amount, 0),
    balanced: soldTotal === paidOut + transferring,
    payouts: [...released].sort((a, b) => time(b) - time(a)),
  };
}

export const PAYOUT_LABEL: Record<PayoutStatus | "none", { text: string; tone: "fair" | "high" | "warn" | "neutral" }> = {
  paid: { text: "โอนเข้าบัญชีแล้ว", tone: "fair" },
  queued: { text: "กำลังโอน (1–2 วันทำการ)", tone: "high" },
  waiting_account: { text: "รอเพิ่มบัญชีรับเงิน", tone: "warn" },
  failed: { text: "โอนไม่สำเร็จ · ระบบจะลองใหม่", tone: "warn" },
  none: { text: "รอเริ่มโอน", tone: "neutral" },
};

// Seller level from completed sales, shown on the seller hub.
export function sellerLevel(sales: number): string {
  if (sales >= 20) return "โกลด์";
  if (sales >= 5) return "ซิลเวอร์";
  if (sales >= 1) return "บรอนซ์";
  return "ผู้ขายใหม่";
}

// ─── Ratings ────────────────────────────────────────────────────────────────

export type RatingSummary = { count: number; average: number; byStar: [number, number, number, number, number] };

// byStar[0] is the number of 1-star reviews … byStar[4] the 5-star ones. Average to one decimal.
export function ratingSummary(ratings: number[]): RatingSummary {
  const byStar: RatingSummary["byStar"] = [0, 0, 0, 0, 0];
  for (const r of ratings) if (r >= 1 && r <= 5) byStar[Math.round(r) - 1]++;
  const count = byStar.reduce((a, b) => a + b, 0);
  const sum = byStar.reduce((s, n, i) => s + n * (i + 1), 0);
  return { count, average: count ? Math.round((sum / count) * 10) / 10 : 0, byStar };
}

// ─── Identity check (seller verification) ───────────────────────────────────

export const digits = (s: string) => s.replace(/\D/g, "");

// Thai national ID: 13 digits, the last one a checksum of the first 12.
export function thaiIdValid(input: string): boolean {
  const id = digits(input);
  if (id.length !== 13) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(id[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(id[12]);
}

// 1-2345-67890-12-3, the way it is printed on the card.
export function formatThaiId(input: string): string {
  const d = digits(input).slice(0, 13);
  const parts = [d.slice(0, 1), d.slice(1, 5), d.slice(5, 10), d.slice(10, 12), d.slice(12, 13)];
  return parts.filter(Boolean).join("-");
}

export const maskThaiId = (input: string) => `x-xxxx-xxxxx-${digits(input).slice(10, 12)}-${digits(input).slice(12, 13)}`;

// Does the payout account belong to the person who verified their identity?
// Titles (นาย, นางสาว, Mr …), extra spaces and letter case are ignored.
// Returns null when the two can't be compared: one is missing, or one is in Thai and the other
// in English (banks often print English names). The server makes the final check.
const NAME_TITLE = /^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|mrs\.?|mr\.?|ms\.?|miss)\s*/i;
const normName = (s: string) => s.normalize("NFC").trim().toLowerCase().replace(NAME_TITLE, "").replace(/\s+/g, " ").trim();
export function namesMatch(verifiedName: string, accountName: string): boolean | null {
  const a = normName(verifiedName);
  const b = normName(accountName);
  if (!a || !b) return null;
  const thai = (x: string) => /[฀-๿]/.test(x);
  if (thai(a) !== thai(b)) return null;
  return a === b;
}

// Laser code on the back of the card: 2 letters + 10 digits (printed as AB1-2345678-90).
// Used only to check with DOPA that the card is real and not cancelled.
export const laserDigits = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
export const laserIdValid = (s: string) => /^[A-Z]{2}\d{10}$/.test(laserDigits(s));
export function formatLaserId(s: string): string {
  const d = laserDigits(s);
  return [d.slice(0, 3), d.slice(3, 10), d.slice(10, 12)].filter(Boolean).join("-");
}

// Thai mobile number: 10 digits starting 06, 08 or 09.
export const thaiMobileValid = (s: string) => /^0[689]\d{8}$/.test(digits(s));

// Whole years between a YYYY-MM-DD birth date and `today`; null if the date isn't real.
export function ageOn(birthDate: string, today: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const born = new Date(Date.UTC(y, mo - 1, d));
  if (born.getUTCFullYear() !== y || born.getUTCMonth() !== mo - 1 || born.getUTCDate() !== d) return null;
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() < mo - 1 || (today.getUTCMonth() === mo - 1 && today.getUTCDate() < d)) age--;
  return age;
}

export type SellerKind = "person" | "company";

// Everything the seller identity check asks for. For a company, the person fields are the
// authorised signatory's, and the payout account belongs to the company.
export type KycInput = {
  kind: SellerKind;
  fullName: string;
  idNumber: string;
  birthDate: string; // YYYY-MM-DD (Gregorian; the form shows Buddhist years like the card)
  laserId: string;
  idPhoto: string | null; // front of the card
  idBackPhoto: string | null;
  facePhoto: string | null; // face only, compared with the card photo
  selfie: string | null; // holding the card next to the face
  shopName: string;
  phone: string;
  address: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  companyName: string;
  companyId: string; // 13-digit juristic person number
  companyCert: string | null; // DBD certificate
  signerIdCopy: string | null; // signed copy of the signatory's ID card
  consent: boolean;
};

// One Thai message per problem field; an empty object means the form can be sent.
export function checkKyc(k: KycInput, today = new Date()): Partial<Record<keyof KycInput, string>> {
  const e: Partial<Record<keyof KycInput, string>> = {};
  const name = k.fullName.trim();
  if (!name) e.fullName = "กรอกชื่อ-นามสกุลตามบัตรประชาชน";
  else if (/\d/.test(name) || !/\s/.test(name)) e.fullName = "ใส่ทั้งชื่อและนามสกุล เว้นวรรคระหว่างกัน";
  if (!digits(k.idNumber)) e.idNumber = "กรอกเลขบัตรประชาชน 13 หลัก";
  else if (!thaiIdValid(k.idNumber)) e.idNumber = "เลขบัตรไม่ถูกต้อง ตรวจอีกครั้ง";
  const age = ageOn(k.birthDate, today);
  if (!k.birthDate) e.birthDate = "เลือกวันเดือนปีเกิดตามบัตร";
  else if (age === null || age < 0 || age > 120) e.birthDate = "วันเกิดไม่ถูกต้อง ตรวจอีกครั้ง";
  if (!laserDigits(k.laserId)) e.laserId = "กรอกรหัสหลังบัตร 12 ตัว";
  else if (!laserIdValid(k.laserId)) e.laserId = "รหัสหลังบัตรคือตัวอังกฤษ 2 ตัว ตามด้วยตัวเลข 10 หลัก";
  if (!k.idPhoto) e.idPhoto = "ถ่ายรูปด้านหน้าบัตร";
  if (!k.idBackPhoto) e.idBackPhoto = "ถ่ายรูปด้านหลังบัตร";
  if (!k.facePhoto) e.facePhoto = "ถ่ายรูปหน้าตรงของคุณ";
  if (!k.selfie) e.selfie = "ถ่ายรูปตัวเองถือบัตร";
  const shop = k.shopName.trim();
  if (shop.length < 2 || shop.length > 40) e.shopName = "ชื่อร้านยาว 2–40 ตัวอักษร";
  if (!thaiMobileValid(k.phone)) e.phone = "เบอร์มือถือ 10 หลัก ขึ้นต้นด้วย 06, 08 หรือ 09";
  if (k.address.trim().length < 10) e.address = "กรอกที่อยู่ปัจจุบันให้ครบ (บ้านเลขที่ ถนน ตำบล อำเภอ จังหวัด)";
  if (!k.bankCode) e.bankCode = "เลือกธนาคาร";
  const acct = digits(k.accountNumber);
  if (acct.length < 10 || acct.length > 15) e.accountNumber = "เลขบัญชี 10–15 หลัก";
  if (!k.accountName.trim()) e.accountName = "กรอกชื่อบัญชีตามสมุดบัญชี";
  else if (k.kind === "person" && namesMatch(k.fullName, k.accountName) === false)
    e.accountName = "ชื่อบัญชีต้องตรงกับชื่อ-นามสกุลบนบัตร ใช้บัญชีคนอื่นรับเงินไม่ได้";
  if (k.kind === "company") {
    if (k.companyName.trim().length < 3) e.companyName = "กรอกชื่อนิติบุคคลตามหนังสือรับรอง";
    if (digits(k.companyId).length !== 13) e.companyId = "เลขทะเบียนนิติบุคคล 13 หลัก";
    if (!k.companyCert) e.companyCert = "แนบหนังสือรับรองบริษัท";
    if (!k.signerIdCopy) e.signerIdCopy = "แนบสำเนาบัตรประชาชนที่เซ็นรับรองแล้ว";
  }
  if (!k.consent) e.consent = "ต้องยอมรับก่อนส่งข้อมูล";
  return e;
}

// ─── Support topics (chat → support team) ───────────────────────────────────

export const SUPPORT_TOPICS = {
  buyer: ["ยังไม่ได้รับของ", "ของไม่ตรงประกาศ", "ผู้ขายไม่ตอบ", "อื่นๆ"],
  seller: ["ผู้ซื้อไม่กดรับของ", "ปัญหาการจัดส่ง", "ผู้ซื้อไม่ตอบ", "อื่นๆ"],
} as const;

// ─── Payout info (seller hub › ตัวเลือกการรับเงิน) ──────────────────────────

// SWIFT codes of the main Thai banks, to fill the field in for the seller.
export const BANK_SWIFT: Record<string, string> = {
  KBANK: "KASITHBK",
  SCB: "SICOTHBK",
  KTB: "KRTHTHBK",
  BBL: "BKKBTHBK",
  BAY: "AYUDTHBK",
  TTB: "TMBKTHBK",
  GSB: "GSBATHBK",
};

export type PayoutInfo = {
  email: string;
  firstName: string;
  lastName: string;
  bankCode: string;
  accountNumber: string;
  nationality: string;
  swift: string;
  street: string;
  city: string;
  province: string;
  postCode: string;
};

// One Thai message per problem field; an empty object means the form can be saved.
export function checkPayoutInfo(p: PayoutInfo): Partial<Record<keyof PayoutInfo, string>> {
  const e: Partial<Record<keyof PayoutInfo, string>> = {};
  const name = (v: string) => v.trim().length >= 1 && !/\d/.test(v);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) e.email = "ใส่อีเมลให้ถูกต้อง";
  if (!name(p.firstName)) e.firstName = "ใส่ชื่อจริงตามสมุดบัญชี";
  if (!name(p.lastName)) e.lastName = "ใส่นามสกุลตามสมุดบัญชี";
  if (!p.bankCode) e.bankCode = "เลือกธนาคาร";
  if (!/^\d{10,15}$/.test(digits(p.accountNumber))) e.accountNumber = "เลขบัญชีต้องเป็นตัวเลข 10–15 หลัก";
  if (!p.nationality.trim()) e.nationality = "เลือกสัญชาติ";
  if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(p.swift.trim().toUpperCase())) e.swift = "รหัส SWIFT มี 8 หรือ 11 ตัว เช่น KASITHBK";
  if (p.street.trim().length < 5) e.street = "ใส่บ้านเลขที่ ถนน และตำบล";
  if (!p.city.trim()) e.city = "ใส่อำเภอหรือเขต";
  if (!p.province.trim()) e.province = "ใส่จังหวัด";
  if (!/^\d{5}$/.test(p.postCode.trim())) e.postCode = "รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก";
  return e;
}
