// Categories with example items. The examples show people (and the AI) what goes where.
// Keep in sync with the category check on listings in supabase/schema.sql.
export const CATEGORY_INFO = [
  { name: "โทรศัพท์และแท็บเล็ต", examples: ["iPhone", "Samsung", "iPad"] },
  { name: "คอมพิวเตอร์และไอที", examples: ["โน้ตบุ๊ก", "PC", "จอ", "อุปกรณ์คอม"] },
  { name: "เกมและอุปกรณ์เกม", examples: ["PS5", "Nintendo Switch", "จอยเกม"] },
  { name: "เสื้อผ้าและแฟชั่น", examples: ["เสื้อวินเทจ", "กางเกง", "รองเท้า"] },
  { name: "นาฬิกาและเครื่องประดับ", examples: ["นาฬิกา", "แหวน", "สร้อย"] },
  { name: "เฟอร์นิเจอร์", examples: ["โต๊ะ", "เก้าอี้", "เตียง", "ตู้"] },
  { name: "เครื่องใช้ไฟฟ้า", examples: ["ตู้เย็น", "ทีวี", "เครื่องซักผ้า"] },
  { name: "รถยนต์และยานพาหนะ", examples: ["รถยนต์", "มอเตอร์ไซค์", "จักรยาน"] },
  { name: "เครื่องมือช่าง", examples: ["สว่าน", "เครื่องตัด", "อุปกรณ์ช่าง"] },
  { name: "หนังสือและการศึกษา", examples: ["หนังสือเรียน", "นิยาย", "การ์ตูน"] },
  { name: "กีฬาและออกกำลังกาย", examples: ["ดัมเบล", "รองเท้ากีฬา", "อุปกรณ์กีฬา"] },
  { name: "กล้องและอุปกรณ์ถ่ายภาพ", examples: ["กล้อง DSLR", "เลนส์", "ขาตั้ง"] },
  { name: "เครื่องดนตรี", examples: ["กีตาร์", "คีย์บอร์ด", "กลอง"] },
  { name: "ของสะสมและของวินเทจ", examples: ["ฟิกเกอร์", "โมเดล", "เหรียญสะสม"] },
  { name: "แม่และเด็ก", examples: ["รถเข็นเด็ก", "ของเล่น", "เสื้อผ้าเด็ก"] },
] as const;

export type Category = (typeof CATEGORY_INFO)[number]["name"];

export const CATEGORIES: Category[] = CATEGORY_INFO.map((c) => c.name);

export function categoryExamples(name: Category): readonly string[] {
  return CATEGORY_INFO.find((c) => c.name === name)?.examples ?? [];
}

// Top-level groups for the main menu, like Nike's ผู้ชาย / ผู้หญิง / เด็ก.
// Every category belongs to exactly one group.
export const CATEGORY_GROUPS: { name: string; categories: Category[] }[] = [
  { name: "ไอทีและเกม", categories: ["โทรศัพท์และแท็บเล็ต", "คอมพิวเตอร์และไอที", "เกมและอุปกรณ์เกม", "กล้องและอุปกรณ์ถ่ายภาพ"] },
  { name: "แฟชั่น", categories: ["เสื้อผ้าและแฟชั่น", "นาฬิกาและเครื่องประดับ"] },
  { name: "บ้านและหอพัก", categories: ["เฟอร์นิเจอร์", "เครื่องใช้ไฟฟ้า", "เครื่องมือช่าง", "แม่และเด็ก"] },
  {
    name: "ไลฟ์สไตล์",
    categories: ["หนังสือและการศึกษา", "กีฬาและออกกำลังกาย", "เครื่องดนตรี", "ของสะสมและของวินเทจ", "รถยนต์และยานพาหนะ"],
  },
];

export type Listing = {
  id: string;
  title: string;
  price: number;
  category: Category;
  condition: string;
  description: string;
  // Estimated market range for this kind of item. In the MVP this is an AI estimate;
  // once the platform has sales, it should come from real sold prices.
  marketLow: number;
  marketHigh: number;
  weightKg?: number;
  photoUrl?: string;
  status?: "active" | "reserved" | "sold" | "removed";
  sellerId?: string;
  seller: { name: string; verified: boolean; sales: number };
  // True for the built-in sample listings shown when no database is configured.
  sample?: boolean;
};

export type PriceBadge = { label: string; tone: "fair" | "high" | "warn" };

// Compare a listing's price with its market range.
// Far below the range is a scam signal, not a bargain.
export function priceBadge(price: number, low: number, high: number): PriceBadge {
  if (price < low * 0.5) return { label: "ระวัง: ถูกผิดปกติ", tone: "warn" };
  if (price > high * 1.1) return { label: "แพงกว่าตลาด", tone: "high" };
  return { label: "ราคาเหมาะสม", tone: "fair" };
}

export function formatBaht(n: number): string {
  return n.toLocaleString("th-TH");
}

// Demo listings. Prices are examples, not real market data.
export const SAMPLE_LISTINGS: Listing[] = [
  {
    id: "gaming-chair",
    title: "เก้าอี้เกมมิ่ง สภาพดี ใช้ 1 ปี",
    price: 2500,
    category: "เฟอร์นิเจอร์",
    condition: "ดี",
    description: "น้ำหนักประมาณ 20 กิโล ปรับเอนได้ มีรอยถลอกเล็กน้อยที่ที่วางแขน นัดรับในแคมปัสได้",
    marketLow: 2300,
    marketHigh: 2700,
    weightKg: 20,
    seller: { name: "[ชื่อผู้ขาย]", verified: true, sales: 12 },
    sample: true,
  },
  {
    id: "white-sneakers",
    title: "รองเท้าผ้าใบสีขาว ใส่ 3 ครั้ง",
    price: 1200,
    category: "เสื้อผ้าและแฟชั่น",
    condition: "ดีมาก",
    description: "ไซซ์ 40 ใส่ไปแค่ 3 ครั้ง มีกล่อง",
    marketLow: 1100,
    marketHigh: 1350,
    seller: { name: "[ชื่อผู้ขาย]", verified: true, sales: 4 },
    sample: true,
  },
  {
    id: "calculus-book",
    title: "หนังสือแคลคูลัส 1",
    price: 380,
    category: "หนังสือและการศึกษา",
    condition: "ดี",
    description: "มีขีดเส้นใต้บางหน้า",
    marketLow: 200,
    marketHigh: 300,
    seller: { name: "[ชื่อผู้ขาย]", verified: true, sales: 2 },
    sample: true,
  },
  {
    id: "wireless-earbuds",
    title: "หูฟังไร้สาย พร้อมกล่องชาร์จ",
    price: 300,
    category: "คอมพิวเตอร์และไอที",
    condition: "ดี",
    description: "ราคาพิเศษ โอนก่อนส่งของ",
    marketLow: 700,
    marketHigh: 900,
    seller: { name: "[ชื่อผู้ขาย]", verified: false, sales: 0 },
    sample: true,
  },
  {
    id: "denim-jacket",
    title: "แจ็คเก็ตยีนส์ ไซซ์ M",
    price: 450,
    category: "เสื้อผ้าและแฟชั่น",
    condition: "ดี",
    description: "ใส่ไม่กี่ครั้ง ไม่มีรอยขาด",
    marketLow: 400,
    marketHigh: 520,
    seller: { name: "[ชื่อผู้ขาย]", verified: true, sales: 7 },
    sample: true,
  },
  {
    id: "desk-lamp",
    title: "โคมไฟตั้งโต๊ะ LED",
    price: 250,
    category: "เครื่องใช้ไฟฟ้า",
    condition: "ดีมาก",
    description: "ปรับความสว่างได้ 3 ระดับ",
    marketLow: 220,
    marketHigh: 320,
    seller: { name: "[ชื่อผู้ขาย]", verified: true, sales: 3 },
    sample: true,
  },
  {
    id: "desk-fan",
    title: "พัดลมตั้งโต๊ะ 12 นิ้ว",
    price: 420,
    category: "เครื่องใช้ไฟฟ้า",
    condition: "ดี",
    description: "ใช้มา 1 เทอม",
    marketLow: 250,
    marketHigh: 350,
    weightKg: 2,
    seller: { name: "[ชื่อผู้ขาย]", verified: true, sales: 1 },
    sample: true,
  },
  {
    id: "gaming-keyboard",
    title: "คีย์บอร์ดเกมมิ่ง มีไฟ",
    price: 890,
    category: "คอมพิวเตอร์และไอที",
    condition: "ดี",
    description: "ปุ่มครบ ไฟทำงานปกติ",
    marketLow: 800,
    marketHigh: 1000,
    seller: { name: "[ชื่อผู้ขาย]", verified: true, sales: 9 },
    sample: true,
  },
];

// Search filters parsed from what the buyer typed or said (see /api/search).
export type Filters = {
  keywords: string[];
  category: string | null;
  maxPrice: number | null;
  minWeightKg: number | null;
};

// Shared by the marketplace and the voice assistant, so both find the same products.
export function matches(l: Listing, f: Filters) {
  if (f.category && l.category !== f.category) return false;
  if (f.maxPrice != null && l.price > f.maxPrice) return false;
  if (f.minWeightKg != null && (l.weightKg ?? 0) < f.minWeightKg) return false;
  if (f.keywords.length) {
    const text = `${l.title} ${l.description} ${l.category}`;
    if (!f.keywords.some((k) => text.includes(k))) return false;
  }
  return true;
}

// How far a price sits from the middle of its market range (0 = right in the middle).
export const fairness = (l: Listing) => Math.abs(l.price - (l.marketLow + l.marketHigh) / 2) / Math.max(1, l.marketHigh);
