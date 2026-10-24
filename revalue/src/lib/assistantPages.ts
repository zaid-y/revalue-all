// Pages the assistant can take people to ("พาไปหน้าลงขาย"). The AI picks a key; only these paths are ever opened.
export const ASSISTANT_PAGES = {
  home: { path: "/", name: "หน้าแรก" },
  sell: { path: "/sell", name: "หน้าลงขาย" },
  myListings: { path: "/my-listings", name: "ประกาศของฉัน" },
  saved: { path: "/saved", name: "รายการที่บันทึกไว้" },
  chat: { path: "/chat", name: "แชท" },
  orders: { path: "/orders", name: "คำสั่งซื้อ" },
  wallet: { path: "/wallet", name: "กระเป๋าคอยน์" },
  topup: { path: "/wallet/topup", name: "หน้าเติมคอยน์" },
  withdraw: { path: "/wallet/withdraw", name: "หน้าถอนคอยน์" },
  myShop: { path: "/seller", name: "ร้านของฉัน (จัดการร้าน)" },
  verify: { path: "/seller/verify", name: "หน้ายืนยันตัวตนผู้ขาย" },
  settings: { path: "/settings", name: "ตั้งค่า" },
  login: { path: "/login", name: "หน้าเข้าสู่ระบบ" },
} as const;

export type AssistantPage = keyof typeof ASSISTANT_PAGES;
export const ASSISTANT_PAGE_KEYS = Object.keys(ASSISTANT_PAGES) as [AssistantPage, ...AssistantPage[]];
