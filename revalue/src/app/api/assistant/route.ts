import { NextResponse } from "next/server";
import { AIBusyError, AIUnavailableError, assistantTurn, type AssistantMessage } from "@/lib/ai";
import { ASSISTANT_PAGES } from "@/lib/assistantPages";
import { EN } from "@/lib/i18n/en";
import { makeTranslator } from "@/lib/i18n/translate";
import { PHOTO_BUCKET } from "@/lib/config";
import { fairness, formatBaht, matches, priceBadge, type Listing } from "@/lib/listings";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { getAdminSupabase } from "@/lib/supabase/server";

const toEnglish = makeTranslator(EN);
type Say = (thai: string) => string;

type Found = { id: string; title: string; price: number; photoUrl: string | null; badge: { label: string; tone: string } };

// One turn of the floating voice assistant. The AI decides what the person wants; for shopping
// this route finds the products itself, so the spoken answer only names real listings and prices.
export async function POST(req: Request) {
  let messages: AssistantMessage[];
  let lang: "th" | "en" = "th";
  try {
    const body = await req.json();
    if (body.lang === "en") lang = "en";
    messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter((m: AssistantMessage) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
      .slice(-10) // recent turns are enough for follow-ups
      .map((m: AssistantMessage) => ({ role: m.role, content: m.content.slice(0, 500) }));
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (messages.at(-1)?.role !== "user") return NextResponse.json({ error: "พูดหรือพิมพ์สิ่งที่อยากได้ก่อน" }, { status: 400 });
  if (!rateLimit(`assistant:${clientIp(req)}`, 40, 60 * 60 * 1000).ok) {
    return NextResponse.json({ error: "คุยกับผู้ช่วยบ่อยเกินไป ลองใหม่ในอีกสักครู่" }, { status: 429 });
  }

  let turn;
  try {
    turn = await assistantTurn(messages, lang);
  } catch (err) {
    if (err instanceof AIBusyError || err instanceof AIUnavailableError) return NextResponse.json({ error: err.message }, { status: 503 });
    console.error("assistant failed", err);
    return NextResponse.json({ error: "ผู้ช่วยตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้ง" }, { status: 502 });
  }

  // The server's own sentences, in the language the person chose (the AI's reply already is).
  const say: Say = lang === "en" ? (thai) => toEnglish(thai) ?? thai : (thai) => thai;
  const admin = getAdminSupabase();
  if (turn.intent === "go") return NextResponse.json({ ...turn, results: [], ...(await goTo(turn.go, admin, say)) });
  if (turn.intent !== "search" || !turn.filters) return NextResponse.json({ ...turn, results: [] });

  if (!admin) return NextResponse.json({ ...turn, results: [], reply: say("ยังไม่ได้เชื่อมต่อฐานข้อมูลสินค้า") });
  const { data } = await admin
    .from("listings")
    .select("id, title, description, category, price, market_low, market_high, weight_kg, photo_path")
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(500); // shortcut: matches in memory over the newest 500; move to a database search when listings grow
  const listings = (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    price: r.price,
    marketLow: r.market_low,
    marketHigh: r.market_high,
    weightKg: r.weight_kg ?? undefined,
    photoPath: r.photo_path,
  }));
  const hits = listings
    .filter((l) => matches(l as unknown as Listing, turn.filters!))
    .sort((a, b) => fairness(a as unknown as Listing) - fairness(b as unknown as Listing))
    .slice(0, 3);

  const results: Found[] = hits.map((l) => ({
    id: l.id,
    title: l.title,
    price: l.price,
    photoUrl: l.photoPath ? admin.storage.from(PHOTO_BUCKET).getPublicUrl(l.photoPath).data.publicUrl : null,
    badge: priceBadge(l.price, l.marketLow, l.marketHigh),
  }));

  // Spoken summary built from the real results.
  const said = results.length
    ? say(`เจอ ${results.length} ชิ้นที่ราคาคุ้มที่สุด`) +
      " " +
      results.map((r, i) => say(`${i + 1}. ${r.title} ราคา ${formatBaht(r.price)} บาท${r.badge.tone === "fair" ? "" : ` ${r.badge.label}`}`)).join(" ")
    : say("ยังไม่เจอสินค้าที่ตรงกับที่ขอ ลองเปลี่ยนคำค้นหรือเพิ่มงบดูนะ");
  return NextResponse.json({ ...turn, reply: `${turn.reply} ${said}`.trim(), results });
}

// Where "พาไป…" leads: a known page, or a seller's shop found by name. Returns the path and what to say.
async function goTo(go: { page: keyof typeof ASSISTANT_PAGES | null; shop: string | null } | null, admin: ReturnType<typeof getAdminSupabase>, say: Say) {
  // The reply is built here, so it is in the chosen language even when the AI answered in the other one.
  if (go?.page && ASSISTANT_PAGES[go.page]) return { goTo: ASSISTANT_PAGES[go.page].path, reply: say(`กำลังพาไป${ASSISTANT_PAGES[go.page].name}ค่ะ`) };
  // "ร้านมายด์" / "zayd's shop" → the name only.
  const name = go?.shop?.trim().replace(/^ร้าน\s*/, "").replace(/'s\b|\b(shop|store)\b/gi, "").trim();
  if (!name) return { reply: say("อยากให้พาไปหน้าไหนคะ เช่น หน้าลงขาย กระเป๋าคอยน์ หรือร้านของใคร") };
  if (!admin) return { reply: say("ยังไม่ได้เชื่อมต่อฐานข้อมูลร้านค้าค่ะ") };
  // Escape LIKE wildcards so the spoken name is matched as plain text.
  const { data } = await admin
    .from("profiles")
    .select("id, display_name, verified")
    .ilike("display_name", `%${name.replace(/[\\%_]/g, "\\$&")}%`)
    .eq("blocked", false)
    .order("verified", { ascending: false })
    .limit(5);
  const shops = data ?? [];
  const shop = shops.find((s) => s.display_name.toLowerCase() === name.toLowerCase()) ?? shops[0];
  if (!shop) return { reply: say(`ไม่เจอร้านชื่อ ${name} ค่ะ ลองพูดชื่อร้านอีกครั้งนะคะ`) };
  return { goTo: `/shop/${shop.id}`, reply: say(`กำลังพาไปร้าน ${shop.display_name} ค่ะ`) };
}
