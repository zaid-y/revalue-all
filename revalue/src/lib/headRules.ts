// Checks for head-admin changes to customers and staff. Each returns an error message in Thai, or null when allowed.

export const MAX_ADJUST = 100_000;

export function checkCoins(coins: unknown, reason: unknown, available: number): string | null {
  if (!Number.isInteger(coins) || coins === 0) return "ใส่จำนวนคอยน์เป็นจำนวนเต็มที่ไม่ใช่ 0";
  if (Math.abs(coins as number) > MAX_ADJUST) return `ปรับได้ครั้งละไม่เกิน ${MAX_ADJUST.toLocaleString("th-TH")} คอยน์`;
  if (typeof reason !== "string" || reason.trim().length < 3) return "ใส่เหตุผลอย่างน้อย 3 ตัวอักษร";
  // Coins held for a pending withdrawal or a purchase are not "available", so they can't be taken away.
  if (available + (coins as number) < 0) return `หักได้ไม่เกินยอดที่ใช้ได้ (${available.toLocaleString("th-TH")} คอยน์)`;
  return null;
}

export type ProfilePatch = { display_name?: string; university?: string | null; verified?: boolean; sales_count?: number };

export function checkProfile(input: Record<string, unknown>): { patch: ProfilePatch } | { error: string } {
  const patch: ProfilePatch = {};
  if ("display_name" in input) {
    const n = typeof input.display_name === "string" ? input.display_name.trim() : "";
    if (n.length < 1 || n.length > 60) return { error: "ชื่อที่แสดงต้องยาว 1-60 ตัวอักษร" };
    patch.display_name = n;
  }
  if ("university" in input) {
    const u = typeof input.university === "string" ? input.university.trim() : "";
    if (u.length > 120) return { error: "ชื่อมหาวิทยาลัยยาวเกินไป" };
    patch.university = u || null;
  }
  if ("verified" in input) {
    if (typeof input.verified !== "boolean") return { error: "ค่ายืนยันตัวตนไม่ถูกต้อง" };
    patch.verified = input.verified;
  }
  if ("sales_count" in input) {
    const s = input.sales_count;
    if (!Number.isInteger(s) || (s as number) < 0 || (s as number) > 100_000) return { error: "จำนวนขายสำเร็จต้องเป็น 0 ขึ้นไป" };
    patch.sales_count = s as number;
  }
  if (!Object.keys(patch).length) return { error: "ไม่มีอะไรให้เปลี่ยน" };
  return { patch };
}

type Role = "admin" | "head" | null;

// Staff changes: never your own role (so a head can't lock themselves out), and never the last head.
export function checkRole(p: { actorId: string; targetId: string; current: Role; next: unknown; heads: number }): string | null {
  if (p.next !== null && p.next !== "admin" && p.next !== "head") return "ไม่รู้จักบทบาทนี้";
  if (p.actorId === p.targetId) return "เปลี่ยนบทบาทของตัวเองไม่ได้";
  if (p.current === "head" && p.next !== "head" && p.heads <= 1) return "ต้องมีหัวหน้าแอดมินอย่างน้อย 1 คน";
  if (p.current === p.next) return "บทบาทนี้อยู่แล้ว";
  return null;
}

export function checkBlock(p: { actorId: string; targetId: string; targetRole: Role; blocked: unknown; reason: unknown }): string | null {
  if (typeof p.blocked !== "boolean") return "ค่าบล็อกไม่ถูกต้อง";
  if (p.actorId === p.targetId) return "บล็อกบัญชีตัวเองไม่ได้";
  if (p.blocked && p.targetRole === "head") return "บล็อกหัวหน้าแอดมินไม่ได้ ให้ปลดบทบาทก่อน";
  if (typeof p.reason !== "string" || p.reason.trim().length < 3) return "ใส่เหตุผลอย่างน้อย 3 ตัวอักษร";
  return null;
}
