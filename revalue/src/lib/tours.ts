// First-visit guides: a few steps per page, each pointing at an element marked data-tour="…".
// A step whose element isn't on screen (hidden on this screen size, or the page shows a gate
// instead) is skipped. Seen guides are remembered in this browser only.

export type TourStep = { target?: string; title: string; body: string; link?: { href: string; label: string } };
export type Tour = { id: string; steps: TourStep[] };

const TOURS: { match: (path: string) => boolean; tour: Tour }[] = [
  {
    match: (p) => p === "/",
    tour: {
      id: "home",
      steps: [
        { title: "ยินดีต้อนรับสู่ ReValue", body: "ตลาดของมือสองสำหรับนักศึกษา จ่ายผ่านระบบกักเงิน ผู้ขายได้เงินเมื่อคุณได้ของแล้ว ขอแนะนำสั้นๆ ไม่ถึง 1 นาที", link: { href: "/about", label: "ReValue คืออะไร? ดูเรื่องราวของเรา" } },
        { target: "search", title: "ค้นหาด้วยคำหรือเสียง", body: "พิมพ์สิ่งที่อยากได้ หรือกดไมค์แล้วพูด เช่น “หูฟังไร้สาย งบไม่เกิน 1,000 บาท”" },
        { target: "categories", title: "เลือกตามหมวด", body: "กดหมวดเพื่อดูเฉพาะของที่สนใจ" },
        { target: "sort", title: "เรียงผลลัพธ์", body: "เรียงตามของใหม่ ราคา หรือราคาคุ้มที่สุด ทุกชิ้นมีป้ายเทียบราคาตลาด" },
        { target: "voice", title: "ผู้ช่วย ReValue AI", body: "กดแล้วพูดได้เลย ให้ช่วยหาของ หรือพาไปหน้าที่ต้องการ" },
        { target: "sell", title: "อยากขายของ?", body: "กดลงขาย ถ่ายรูปเดียว AI เขียนประกาศและแนะนำราคาให้" },
      ],
    },
  },
  {
    match: (p) => p === "/sell",
    tour: {
      id: "sell",
      steps: [
        { target: "sell-steps", title: "ลงขายใน 3 ขั้น", body: "ถ่ายรูป ตรวจและแก้ประกาศ แล้วโพสต์ ดูได้ตลอดว่าอยู่ขั้นไหน" },
        { target: "sell-photo", title: "ถ่ายหรือเลือกรูป", body: "ถ่ายของชิ้นเดียว หรือหลายชิ้นในรูปเดียว AI แยกให้ทีละชิ้น" },
        { target: "sell-review", title: "ตรวจก่อนลงขาย", body: "AI กรอกชื่อ รายละเอียด และราคาแนะนำ แก้ได้ทุกช่อง ประกาศขึ้นเว็บเมื่อคุณกดยืนยันเท่านั้น" },
      ],
    },
  },
  {
    match: (p) => p.startsWith("/product/"),
    tour: {
      id: "product",
      steps: [
        { target: "gallery", title: "ดูรูปให้ครบ", body: "ดูรูปทุกมุม และอ่านสภาพสินค้าก่อนตัดสินใจ" },
        { target: "buy", title: "ซื้ออย่างปลอดภัย", body: "นัดรับที่โรงเรียน: ดูของก่อนแล้วค่อยจ่าย ส่งพัสดุ: จ่ายในระบบ เงินถูกกักไว้จนคุณยืนยันว่าได้ของ อย่าโอนเงินก่อนเจอกันหรือก่อนได้ของ" },
      ],
    },
  },
  {
    match: (p) => p === "/chat",
    tour: {
      id: "chat",
      steps: [
        { target: "chat-list", title: "แชตทั้งหมดอยู่ที่นี่", body: "เลือกแชตเพื่อคุยกับผู้ซื้อหรือผู้ขาย จุดแดงคือมีข้อความใหม่" },
        { target: "chat-tips", title: "ส่งของและรับของในแชต", body: "เปิดแชตแล้ว ด้านขวาจะมีขั้นตอนส่งของ ยืนยันรับของ และรีวิว ถ้าส่งพัสดุ จ่ายเงินในระบบเท่านั้น" },
      ],
    },
  },
  {
    match: (p) => p === "/seller",
    tour: {
      id: "seller",
      steps: [
        { target: "seller-tabs", title: "เมนูร้านของคุณ", body: "สลับดูภาพรวม รายการขาย การรับเงิน และการซื้อของคุณ" },
        { target: "seller-overview", title: "ยอดขายและเงิน", body: "ดูยอดขาย เงินที่โอนแล้ว และเงินที่รอโอน ในที่เดียว" },
      ],
    },
  },
  {
    match: (p) => p === "/wallet",
    tour: {
      id: "wallet",
      steps: [
        { target: "wallet-balance", title: "ยอดคอยน์ของคุณ", body: "ใช้คอยน์ซื้อของในเว็บได้ทันที" },
        { target: "wallet-actions", title: "เติมและถอน", body: "เติมคอยน์ หรือถอนเป็นเงินสดเข้าบัญชี ดูค่าธรรมเนียมได้ก่อนกดยืนยันทุกครั้ง" },
        { target: "wallet-history", title: "ประวัติรายการ", body: "ทุกการเติม ใช้ และถอน อยู่ที่นี่ กรองดูตามประเภทได้" },
      ],
    },
  },
];

export const tourFor = (path: string): Tour | null => TOURS.find((t) => t.match(path))?.tour ?? null;

const KEY = "revalue-tours-v1";

function seenList(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export const tourSeen = (id: string) => seenList().includes(id);

export function markTourSeen(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...seenList(), id])]));
  } catch {
    // Private mode or blocked storage: the guide may show again next time, which is harmless.
  }
}

// Settings → "show the guides again".
export function resetTours() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
