import { NextResponse } from "next/server";
import { AIBusyError, AIUnavailableError, parseSearch, type SearchFilters } from "@/lib/ai";
import { CATEGORIES } from "@/lib/listings";
import { clientIp, rateLimit } from "@/lib/rateLimit";

// Rule-based parsing used when AI is not configured.
function basicFilters(q: string): SearchFilters {
  const num = (re: RegExp) => {
    const m = re.exec(q.replace(/,/g, ""));
    return m ? Number(m[1]) : null;
  };
  const maxPrice = num(/(?:งบ|ไม่เกิน|ต่ำกว่า)\s*(\d+)/);
  const minWeightKg = num(/(\d+)\s*(?:กิโล|กก|kg)/i);
  const category = CATEGORIES.find((c) => q.includes(c)) ?? null;
  const keywords = q
    .replace(/(?:งบ|ไม่เกิน|ต่ำกว่า)\s*[\d,]+\s*(?:บาท)?/g, " ")
    .replace(/[\d,]+\s*(?:กิโล\S*|กก\.?|kg)\s*(?:ขึ้นไป)?/gi, " ")
    .replace(/อยากได้|หา|มือสอง|น้ำหนัก|ราคา|ถูกๆ|ถูก ๆ|หน่อย|ครับ|ค่ะ/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
  return { keywords, category, maxPrice, minWeightKg };
}

export async function POST(req: Request) {
  let q = "";
  try {
    q = String((await req.json()).q ?? "").slice(0, 300);
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (!q.trim()) return NextResponse.json({ filters: basicFilters(""), ai: false });

  // Over the limit, fall back to free rule-based parsing instead of failing the search.
  if (!rateLimit(`search:${clientIp(req)}`, 60, 60 * 60 * 1000).ok) {
    return NextResponse.json({ filters: basicFilters(q), ai: false });
  }

  try {
    return NextResponse.json({ filters: await parseSearch(q), ai: true });
  } catch (err) {
    if (!(err instanceof AIUnavailableError || err instanceof AIBusyError)) console.error("search parse failed", err);
    return NextResponse.json({ filters: basicFilters(q), ai: false });
  }
}
