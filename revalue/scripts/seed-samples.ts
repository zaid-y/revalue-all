// Uploads the built-in sample listings to Supabase under one seller account,
// with a drawn photo each. Safe to re-run: skips titles that seller already has.
// Run: node --env-file=.env.local --experimental-strip-types scripts/seed-samples.ts [seller display_name]
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { SAMPLE_LISTINGS } from "../src/lib/listings.ts";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

// Simple drawings per sample id (800x800 canvas).
const ART: Record<string, string> = {
  "gaming-chair": `<rect x="300" y="150" width="200" height="300" rx="40" fill="#1b1b1b"/><rect x="330" y="180" width="140" height="240" rx="30" fill="#c0392b"/><rect x="260" y="440" width="280" height="60" rx="25" fill="#1b1b1b"/><rect x="390" y="500" width="20" height="120" fill="#555"/><path d="M300 640 h200" stroke="#555" stroke-width="20" stroke-linecap="round"/>`,
  "white-sneakers": `<path d="M180 520 q20-140 120-150 q60 60 160 70 q120 10 160 80 v40 h-440z" fill="#fafafa" stroke="#bbb" stroke-width="6"/><rect x="180" y="560" width="440" height="30" rx="12" fill="#ddd"/><path d="M320 420 l40 30 M350 405 l40 30 M380 395 l40 30" stroke="#999" stroke-width="8"/>`,
  "calculus-book": `<rect x="250" y="160" width="300" height="420" rx="14" fill="#1f4e9a"/><rect x="270" y="180" width="260" height="380" rx="8" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="4"/><text x="400" y="360" font-family="Tahoma" font-size="44" font-weight="bold" fill="#fff" text-anchor="middle">CALCULUS 1</text><text x="400" y="410" font-family="Tahoma" font-size="60" fill="#f0b429" text-anchor="middle">∫ dx</text>`,
  "wireless-earbuds": `<rect x="270" y="330" width="260" height="190" rx="90" fill="#f4f4f4" stroke="#ccc" stroke-width="6"/><path d="M270 420 h260" stroke="#ccc" stroke-width="4"/><circle cx="330" cy="250" r="45" fill="#fff" stroke="#ccc" stroke-width="6"/><rect x="318" y="270" width="24" height="90" rx="12" fill="#fff" stroke="#ccc" stroke-width="6"/><circle cx="470" cy="250" r="45" fill="#fff" stroke="#ccc" stroke-width="6"/><rect x="458" y="270" width="24" height="90" rx="12" fill="#fff" stroke="#ccc" stroke-width="6"/>`,
  "denim-jacket": `<path d="M280 200 l-110 80 l40 330 h380 l40-330 l-110-80 l-120 60z" fill="#3b6aa0"/><path d="M400 260 v350" stroke="#2a4f7a" stroke-width="8"/><rect x="300" y="330" width="70" height="60" fill="#2f5d8f" stroke="#f0b429" stroke-dasharray="8 6" stroke-width="3"/><rect x="430" y="330" width="70" height="60" fill="#2f5d8f" stroke="#f0b429" stroke-dasharray="8 6" stroke-width="3"/>`,
  "desk-lamp": `<rect x="270" y="580" width="220" height="40" rx="18" fill="#333"/><path d="M380 590 l-60-220 l140-120" stroke="#333" stroke-width="22" fill="none" stroke-linecap="round"/><path d="M430 200 l140 60 l-60 120z" fill="#333"/><path d="M520 330 l80 140" stroke="#f0b429" stroke-width="80" stroke-opacity=".25" stroke-linecap="round"/>`,
  "desk-fan": `<circle cx="400" cy="320" r="170" fill="#eaf2fb" stroke="#9db4cc" stroke-width="10"/><g fill="#5b8bd0"><ellipse cx="400" cy="240" rx="40" ry="75"/><ellipse cx="470" cy="360" rx="40" ry="75" transform="rotate(120 470 360)"/><ellipse cx="330" cy="360" rx="40" ry="75" transform="rotate(240 330 360)"/></g><circle cx="400" cy="320" r="28" fill="#2f4f7a"/><rect x="385" y="490" width="30" height="100" fill="#9db4cc"/><rect x="300" y="590" width="200" height="35" rx="16" fill="#9db4cc"/>`,
  "gaming-keyboard": `<rect x="120" y="300" width="560" height="220" rx="24" fill="#1b1b1b"/>${Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 12 }, (_, c) => `<rect x="${145 + c * 43}" y="${325 + r * 46}" width="36" height="38" rx="6" fill="hsl(${(c * 30 + r * 20) % 360} 80% 60%)" fill-opacity=".85"/>`).join(""),
  ).join("")}`,
};

function photoSvg(id: string, title: string) {
  const safe = title.replace(/[&<>]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6f4ec"/><stop offset="1" stop-color="#dfe6dc"/></linearGradient></defs>
<rect width="800" height="800" fill="url(#g)"/><ellipse cx="400" cy="660" rx="260" ry="26" fill="#000" fill-opacity=".08"/>
${ART[id] ?? ""}
<text x="400" y="730" font-family="Leelawadee UI, Tahoma" font-size="34" fill="#44524b" text-anchor="middle">${safe}</text>
<text x="770" y="40" font-family="Tahoma" font-size="20" fill="#44524b" fill-opacity=".6" text-anchor="end">ตัวอย่าง</text></svg>`;
}

const sellerName = process.argv[2];
const profiles = await sb.from("profiles").select("id, display_name").order("created_at");
if (profiles.error) throw profiles.error;
const seller = sellerName ? profiles.data.find((p) => p.display_name === sellerName) : profiles.data[0];
if (!seller) throw new Error(`No profile named ${sellerName}`);

const existing = await sb.from("listings").select("title").eq("seller_id", seller.id);
if (existing.error) throw existing.error;
const have = new Set(existing.data.map((r) => r.title));

for (const s of SAMPLE_LISTINGS) {
  if (have.has(s.title)) {
    console.log("skip (exists):", s.title);
    continue;
  }
  const jpg = await sharp(Buffer.from(photoSvg(s.id, s.title))).jpeg({ quality: 85 }).toBuffer();
  const path = `${seller.id}/${randomUUID()}.jpg`;
  const up = await sb.storage.from("listing-photos").upload(path, jpg, { contentType: "image/jpeg" });
  if (up.error) throw up.error;
  const ins = await sb.from("listings").insert({
    seller_id: seller.id,
    title: s.title,
    description: s.description,
    category: s.category,
    condition: s.condition,
    price: s.price,
    market_low: s.marketLow,
    market_high: s.marketHigh,
    weight_kg: s.weightKg ?? null,
    photo_path: path,
  });
  if (ins.error) {
    await sb.storage.from("listing-photos").remove([path]); // don't leave an orphan photo
    throw ins.error;
  }
  console.log("added:", s.title);
}
