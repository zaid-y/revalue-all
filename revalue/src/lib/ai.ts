import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { createHash } from "node:crypto";
import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { fromBox2d } from "./box";
import { checkPrices } from "./pricing";
import { quotaWaitMs } from "./quota";
import { pcmFromWav } from "./wav";
import { z } from "zod";
import { CATEGORIES, CATEGORY_INFO } from "./listings";
import { ASSISTANT_PAGE_KEYS, ASSISTANT_PAGES } from "./assistantPages";

const MODEL = "claude-opus-5-5";

// Server-side refusal fallback: if a request is declined, the API re-runs it on a
// fallback model chosen by refusal category, inside the same call.
const FALLBACK = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default" as const,
};

let client: Anthropic | null = null;
function getClient() {
  // Reads ANTHROPIC_API_KEY (or another configured credential) from the environment.
  client ??= new Anthropic();
  return client;
}

export class AIUnavailableError extends Error {}

const categoryEnum = z.enum(CATEGORIES as [string, ...string[]]);

// Category names with example items, so the AI picks the right one (e.g. a PS5 is a game, not IT).
const CATEGORY_GUIDE = `หมวดสินค้า (category) ที่ใช้ได้ พร้อมตัวอย่าง:\n${CATEGORY_INFO.map((c) => `- ${c.name}: เช่น ${c.examples.join(", ")}`).join("\n")}`;

export const DetectedItemSchema = z.object({
  name: z.string().describe("ชื่อสั้นของสิ่งของ ภาษาไทย"),
  title: z.string().describe("ชื่อประกาศขาย ภาษาไทย กระชับ บอกสภาพ"),
  category: categoryEnum,
  condition: z.enum(["ดีมาก", "ดี", "พอใช้"]),
  description: z.string().describe("คำอธิบายประกาศ 1-2 ประโยค ภาษาไทย บอกตำหนิที่เห็นตามจริง"),
  newPrice: z.number().int().describe("ราคาซื้อของใหม่ในไทยตอนนี้ของรุ่นนี้เป็นบาท ถ้าเลิกขายแล้วใช้รุ่นใกล้เคียงที่ยังขายอยู่"),
  priceFast: z.number().int().describe("ราคาบาทที่น่าจะขายออกเร็ว"),
  priceMid: z.number().int().describe("ราคาบาทที่สมดุล"),
  priceHigh: z.number().int().describe("ราคาบาทสูงสุดที่ยังสมเหตุสมผล"),
  confidence: z.enum(["high", "medium", "low"]),
  box: z
    .object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })
    .describe("กรอบรอบสิ่งของนี้ในรูป เป็นสัดส่วน 0-1 ของความกว้าง/สูงรูป วัดจากมุมซ้ายบน (x,y = มุมซ้ายบนของกรอบ)"),
});
export type DetectedItem = z.infer<typeof DetectedItemSchema>;

// Things in the photo the AI will not list (a person, a pet, food, an ID card, a banned item), with the reason.
const NotProductSchema = z.object({
  what: z.string().describe("สิ่งที่เห็น ภาษาไทยสั้นๆ เช่น คน แมว บัตรประชาชน บุหรี่ไฟฟ้า"),
  reason: z.string().describe("เหตุผลสั้นๆ ภาษาไทยว่าทำไมลงขายไม่ได้"),
});
export type NotProduct = z.infer<typeof NotProductSchema>;
export type PhotoScan = { items: DetectedItem[]; notProducts: NotProduct[] };

const AnalyzeSchema = z.object({ items: z.array(DetectedItemSchema), notProducts: z.array(NotProductSchema) });

// Gemini places boxes far better in the format it was trained on; converted with fromBox2d.
const GeminiAnalyzeSchema = z.object({
  items: z.array(
    DetectedItemSchema.omit({ box: true }).extend({
      box_2d: z.array(z.number()).length(4).describe("กรอบรอบสิ่งของ [ymin, xmin, ymax, xmax] สเกล 0-1000"),
    }),
  ),
  notProducts: z.array(NotProductSchema),
});

const ANALYZE_PROMPT = `คุณคือผู้ช่วยตั้งราคาของมือสองในตลาดประเทศไทย สำหรับนักศึกษาที่อยากขายของที่ไม่ได้ใช้แล้ว
ดูรูปนี้ แล้วแยกสิ่งของทุกชิ้นที่ขายต่อได้ (ไม่เกิน 12 ชิ้น) ข้ามสิ่งที่เป็นเฟอร์นิเจอร์ติดห้องหรือมองไม่ชัด
สำหรับแต่ละชิ้น ประเมินราคามือสองเป็นเงินบาท ตามราคาที่น่าจะขายได้จริงในไทย (ไม่ใช่ราคาตั้งขาย) โดยให้ priceFast <= priceMid <= priceHigh
คิดราคามือสองจากราคาใหม่ (newPrice) เสมอ: ดูว่าของใหม่รุ่นนี้ขายในไทยเท่าไหร่ แล้วลดตามสภาพ อายุ และความต้องการในตลาด ราคามือสองต้องต่ำกว่าราคาใหม่ (ยกเว้นของสะสม นาฬิกา เครื่องประดับที่ราคาขึ้นได้)
ถ้าไม่แน่ใจรุ่นหรือสภาพ ให้ confidence เป็น low และอย่าเดาราคาสูงเกินจริง
เขียน title และ description เป็นภาษาไทยที่เป็นธรรมชาติ บอกตำหนิที่เห็นตามจริง และอย่าอ้างสิ่งที่ดูจากรูปไม่ได้ เช่น "ใช้งานได้ปกติ" หรือ "แบตดี" ถ้าจำเป็นให้เขียนว่า "ผู้ขายควรระบุสภาพการใช้งาน"
ถ้าอ่านยี่ห้อ รุ่น หรือชื่อหนังสือจากรูปได้ ให้ใส่ในชื่อประกาศ เพราะช่วยให้ผู้ซื้อค้นเจอ
ห้ามเขียนคำที่ผสมไทยกับอังกฤษในคำเดียว เช่น ให้เขียน "เก้าอี้เกมมิ่ง" ไม่ใช่ "เก้าอี้เกมing" ส่วนชื่อยี่ห้อและรุ่นเขียนเป็นภาษาอังกฤษได้
สิ่งที่ไม่ใช่สินค้า ห้ามใส่ใน items ให้ใส่ใน notProducts พร้อมเหตุผลแทน:
- ไม่ใช่สิ่งของที่ขายได้: คน ใบหน้า สัตว์เลี้ยง อาหารที่กินแล้วหรือกำลังกิน วิว ห้องทั้งห้อง ภาพหน้าจอ ภาพวาดการ์ตูน
- ข้อมูลส่วนตัว: บัตรประชาชน บัตรนักศึกษา เอกสาร สลิปโอนเงิน (บอกให้ผู้ขายอย่าโพสต์)
- ของต้องห้ามบน ReValue: ยาและอาหารเสริม แอลกอฮอล์ บุหรี่และบุหรี่ไฟฟ้า อาวุธ ดอกไม้ไฟ สัตว์มีชีวิต บัญชีหรือไอดีเกม ของปลอม/ก๊อป
ถ้ารูปไม่มีสินค้าเลย ให้ items เป็นอาร์เรย์ว่าง และอธิบายใน notProducts ถ้าทุกอย่างในรูปเป็นสินค้าปกติ notProducts เป็นอาร์เรย์ว่าง
ใส่ box เป็นกรอบที่ครอบสิ่งของชิ้นนั้นให้พอดี เพื่อใช้ตัดเป็นรูปประกาศของชิ้นนั้น ถ้ารูปมีของชิ้นเดียว ให้กรอบครอบของชิ้นนั้นทั้งชิ้น

${CATEGORY_GUIDE}`;

async function claudeAnalyze(base64: string, mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif") {
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      ...FALLBACK,
      output_config: { effort: "medium", format: betaZodOutputFormat(AnalyzeSchema) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
            { type: "text", text: ANALYZE_PROMPT },
          ],
        },
      ],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      throw new Error("AI ไม่สามารถวิเคราะห์รูปนี้ได้");
    }
    return response.parsed_output;
  } catch (err) {
    throw claudeError(err);
  }
}

export const SearchFiltersSchema = z.object({
  keywords: z.array(z.string()).describe("คำสำคัญภาษาไทยที่ใช้หาในชื่อสินค้า เช่น เก้าอี้ เกมมิ่ง"),
  category: categoryEnum.nullable(),
  maxPrice: z.number().nullable().describe("งบสูงสุดเป็นบาท ถ้าผู้ใช้บอก"),
  minWeightKg: z.number().nullable().describe("น้ำหนักขั้นต่ำเป็นกิโลกรัม ถ้าผู้ใช้บอก"),
});
export type SearchFilters = z.infer<typeof SearchFiltersSchema>;

const SEARCH_PROMPT = `แปลงสิ่งที่ผู้ใช้อยากซื้อ (ภาษาไทย อาจมาจากการพูด) ให้เป็นตัวกรองค้นหาสินค้ามือสอง ใส่เฉพาะเงื่อนไขที่ผู้ใช้บอกจริง

${CATEGORY_GUIDE}`;

async function claudeSearch(query: string): Promise<SearchFilters> {
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      ...FALLBACK,
      output_config: { effort: "low", format: betaZodOutputFormat(SearchFiltersSchema) },
      system: SEARCH_PROMPT,
      messages: [{ role: "user", content: query }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      throw new Error("AI ไม่สามารถอ่านคำค้นหานี้ได้");
    }
    return response.parsed_output;
  } catch (err) {
    throw claudeError(err);
  }
}

function claudeError(err: unknown): Error {
  if (err instanceof Anthropic.AuthenticationError) {
    console.warn("Anthropic rejected the API key (401):", err.message);
    return new AIUnavailableError("คีย์ ANTHROPIC_API_KEY ไม่ถูกต้องหรือถูกยกเลิก");
  }
  if (err instanceof Anthropic.PermissionDeniedError || err instanceof Anthropic.BadRequestError) {
    console.warn(`Anthropic request refused (${err.status}):`, err.message);
    return new AIUnavailableError("บัญชี AI ใช้งานไม่ได้ (เครดิตหมดหรือไม่มีสิทธิ์)");
  }
  if (err instanceof Error && /api key|apiKey|authentication/i.test(err.message)) {
    return new AIUnavailableError("ยังไม่ได้ตั้งค่า ANTHROPIC_API_KEY");
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new AIUnavailableError("เชื่อมต่อ AI ไม่ได้");
  }
  return err instanceof Error ? err : new Error(String(err));
}

// The AI is temporarily over its quota or overloaded; the caller should ask the user to retry.
export class AIBusyError extends Error {}

// ─── Google Gemini (free tier) ──────────────────────────────────────────────
// Used when no Claude key is set, or when Claude rejects the key or has no credit.
// The free tier allows about 5 requests per minute *per model*, so each task tries a
// second model when the first is busy, doubling capacity.
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
export const GEMINI_LITE_MODEL = process.env.GEMINI_LITE_MODEL || "gemini-flash-lite-latest";
// Photo scans only: about as good as the main model on our test photos, with its own free daily quota
// (each model allows ~20 free requests a day), so scans reach Flash-Lite only after both run out.
export const GEMINI_BACKUP_MODEL = process.env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash";

let gemini: GoogleGenAI | null = null;
function getGemini() {
  gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return gemini;
}

// Gemini reads a plain JSON Schema; drop the "$schema" header Zod adds.
function jsonSchema(schema: z.ZodType) {
  const out = { ...(z.toJSONSchema(schema) as Record<string, unknown>) };
  delete out.$schema;
  return out;
}

type GeminiContents = Parameters<GoogleGenAI["models"]["generateContent"]>[0]["contents"];

// Tries each model in order, moving on only when one is busy (quota or overload).
export async function geminiJson<T>(models: string[], schema: z.ZodType<T>, contents: GeminiContents, system?: string, thinkingLevel?: ThinkingLevel): Promise<T> {
  let last: Error = new AIBusyError("AI มีคนใช้เยอะ ลองใหม่ในอีกสักครู่");
  for (const model of models) {
    try {
      const res = await getGemini().models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: system,
          thinkingConfig: thinkingLevel && { thinkingLevel },
          // Same input, same answer: no sampling randomness, so a photo scanned twice gets the same price.
          temperature: 0,
          seed: 7,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema(schema),
        },
      });
      // The model's JSON is untrusted: validate it before the app uses it.
      return schema.parse(JSON.parse(res.text ?? ""));
    } catch (err) {
      last = geminiError(err, model);
      const retired = err instanceof ApiError && err.status === 404; // try the next model instead of failing
      if (!(last instanceof AIBusyError) && !retired) throw last;
    }
  }
  throw last;
}

function geminiError(err: unknown, model: string): Error {
  if (err instanceof ApiError) {
    console.warn(`Gemini ${model} failed (${err.status}):`, err.message.slice(0, 200));
    if (err.status === 429 || err.status === 503) {
      const wait = /retry in (\d+)/i.exec(err.message)?.[1];
      return new AIBusyError(`AI มีคนใช้เยอะ ลองใหม่ในอีก ${wait ? `${wait} วินาที` : "สักครู่"}`);
    }
    if (err.status === 400 || err.status === 401 || err.status === 403) return new AIUnavailableError("คีย์ GEMINI_API_KEY ไม่ถูกต้อง");
  }
  if (err instanceof SyntaxError || err instanceof z.ZodError) return new Error("AI ตอบกลับในรูปแบบที่อ่านไม่ได้ ลองใหม่อีกครั้ง");
  return err instanceof Error ? err : new Error(String(err));
}

// ─── Provider choice ────────────────────────────────────────────────────────
// Claude first when its key is set; Gemini as the free fallback.
async function withProviders<T>(claude: () => Promise<T>, geminiCall: () => Promise<T>): Promise<T> {
  const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  if (hasClaude) {
    try {
      return await claude();
    } catch (err) {
      if (!(err instanceof AIUnavailableError) || !hasGemini) throw err;
    }
  }
  if (hasGemini) return geminiCall();
  throw new AIUnavailableError("ยังไม่ได้ตั้งค่า GEMINI_API_KEY หรือ ANTHROPIC_API_KEY");
}

// The same photo always gets the same answer, even if the backup model answered the first time.
// shortcut: in-memory per server process, lost on restart; move to a shared table if we run several servers.
const scanCache = new Map<string, PhotoScan>();

export async function analyzePhoto(base64: string, mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"): Promise<PhotoScan> {
  const key = createHash("sha256").update(base64).digest("hex");
  const cached = scanCache.get(key);
  if (cached) return cached;
  // The AI's used price, checked against the new price it named (see pricing.ts).
  const fresh = await analyzeFresh(base64, mediaType);
  const scan = { items: fresh.items.map((it) => ({ ...it, ...checkPrices(it) })), notProducts: fresh.notProducts };
  if (scanCache.size >= 300) scanCache.delete(scanCache.keys().next().value!);
  scanCache.set(key, scan);
  return scan;
}

function analyzeFresh(base64: string, mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif") {
  return withProviders(
    () => claudeAnalyze(base64, mediaType),
    async () => {
      const out = await geminiJson(
        [GEMINI_MODEL, GEMINI_BACKUP_MODEL, GEMINI_LITE_MODEL],
        GeminiAnalyzeSchema,
        [{ role: "user", parts: [{ inlineData: { mimeType: mediaType, data: base64 } }, { text: ANALYZE_PROMPT }] }],
        undefined,
        ThinkingLevel.LOW, // default thinking took 1–3 minutes per photo
      );
      return { items: out.items.map(({ box_2d, ...item }) => ({ ...item, box: fromBox2d(box_2d) })), notProducts: out.notProducts };
    },
  );
}

// Same text, same filters: repeated searches (popular words, back/forward) cost no AI quota.
// shortcut: in-memory per server process, lost on restart; move to a shared cache if we run several servers.
const searchCache = new Map<string, SearchFilters>();

export async function parseSearch(query: string): Promise<SearchFilters> {
  const key = query.trim().toLowerCase().replace(/\s+/g, " ");
  const cached = searchCache.get(key);
  if (cached) return cached;
  const filters = await withProviders(
    () => claudeSearch(query),
    // Lite model first: search is simple, and it answers in ~1 s versus 3-5 s.
    () => geminiJson([GEMINI_LITE_MODEL, GEMINI_MODEL], SearchFiltersSchema, query, SEARCH_PROMPT, ThinkingLevel.LOW),
  );
  if (searchCache.size >= 1000) searchCache.delete(searchCache.keys().next().value!);
  searchCache.set(key, filters);
  return filters;
}

// ─── Voice assistant ────────────────────────────────────────────────────────
// One turn of the floating assistant: what the person wants (shop, sell, or a question),
// search filters for shopping (follow-ups refine the previous ones), details for selling,
// and a short Thai reply that is read aloud. The server adds the matching products.

export const AssistantTurnSchema = z.object({
  intent: z.enum(["search", "sell", "go", "chat"]).describe("search = อยากซื้อ/หาของ, sell = อยากขายของ, go = ขอให้พาไปหน้าหรือร้าน, chat = ถามเรื่องอื่น"),
  reply: z.string().describe("คำตอบภาษาไทยสั้นๆ 1-2 ประโยค เป็นภาษาพูดที่อ่านออกเสียงได้ ไม่ใส่สัญลักษณ์หรือลิสต์"),
  filters: SearchFiltersSchema.nullable().describe("เมื่อ intent = search: ตัวกรองค้นหา รวมเงื่อนไขจากข้อความก่อนหน้าที่ยังใช้อยู่"),
  sell: z
    .object({
      title: z.string().nullable().describe("ชื่อสินค้าสั้นๆ ถ้าผู้ใช้บอก"),
      description: z.string().nullable().describe("รายละเอียดตามที่ผู้ใช้เล่า เช่น อายุการใช้งาน ตำหนิ อุปกรณ์ที่ให้"),
      condition: z.enum(["ดีมาก", "ดี", "พอใช้"]).nullable(),
      price: z.number().int().nullable().describe("ราคาที่อยากขายเป็นบาท ถ้าผู้ใช้บอก"),
      ready: z.boolean().describe("true เมื่อถามครบแล้วหรือผู้ใช้ขอไปต่อ ระบบจะพาไปหน้าลงขาย"),
    })
    .nullable()
    .describe("เมื่อ intent = sell: รายละเอียดทั้งหมดที่ได้จากบทสนทนาจนถึงตอนนี้"),
  go: z
    .object({
      page: z.enum(ASSISTANT_PAGE_KEYS).nullable().describe("หน้าที่ผู้ใช้ขอให้พาไป"),
      shop: z.string().nullable().describe("ชื่อร้านหรือชื่อผู้ขายที่ผู้ใช้ขอให้พาไป ตามที่ผู้ใช้พูด"),
    })
    .nullable()
    .describe("เมื่อ intent = go: ใส่ page หรือ shop อย่างใดอย่างหนึ่ง"),
});
export type AssistantTurn = z.infer<typeof AssistantTurnSchema>;
export type AssistantMessage = { role: "user" | "assistant"; content: string };

const ASSISTANT_PROMPT = `คุณคือผู้ช่วยเสียงของ ReValue ตลาดซื้อขายของมือสองสำหรับนักศึกษาไทย พูดภาษาไทยเป็นกันเอง สั้น และชัด ลงท้ายด้วย "ค่ะ" หรือ "คะ" เสมอ
- ถ้าผู้ใช้อยากซื้อหรือหาของ: intent = search ใส่ filters (คำค้นสั้นๆ ที่น่าจะอยู่ในชื่อสินค้า ทั้งไทยและอังกฤษถ้าเหมาะ) ถ้าเป็นคำถามต่อเนื่อง เช่น "ถูกกว่านี้มีไหม" ให้ใช้เงื่อนไขเดิมแล้วปรับตามที่ขอ reply เป็นประโยคนำสั้นๆ เช่น "ได้เลย กำลังหาเก้าอี้เกมมิ่งงบไม่เกินสามพันบาท" ห้ามแต่งชื่อสินค้าหรือราคาเอง ระบบจะบอกผลเอง
- ถ้าผู้ใช้อยากขายของ: intent = sell แล้วสัมภาษณ์เหมือนพนักงานรับฝากขาย เพื่อให้ประกาศน่าเชื่อถือ
  เรื่องที่ต้องรู้: ยี่ห้อและรุ่น, ใช้มานานแค่ไหน, ตำหนิหรือรอย, ใช้งานได้ปกติไหม (เช่น แบต เสียง หน้าจอ ตามประเภทของ), มีกล่องหรืออุปกรณ์อะไรให้บ้าง, ราคาที่อยากได้
  ถามเฉพาะเรื่องที่ยังไม่รู้ ทีละ 1 คำถาม (รวมเรื่องใกล้กันได้ไม่เกิน 2 เรื่อง) ให้เหมาะกับของชิ้นนั้น เช่น หูฟังถามเรื่องเสียงและแบต รองเท้าถามไซซ์ หนังสือถามว่ามีรอยเขียนไหม
  ใส่ sell ทุกครั้งโดยรวมทุกอย่างที่ผู้ใช้เล่ามาตั้งแต่ต้น description เขียนเป็นประโยคประกาศขายที่ครบ ระหว่างถาม ready = false
  ready = true เมื่อรู้ครบ หรือถามไปแล้ว 4 ครั้ง หรือผู้ใช้บอกว่าพอแล้ว/ไม่รู้/ข้าม ถ้าไม่รู้ราคาให้ price = null เพราะ AI จะเสนอราคาจากรูปให้ ตอน ready = true ให้ reply สรุปสั้นๆ แล้วขอให้กดปุ่มถ่ายรูปด้านล่าง เพื่อให้ AI วิเคราะห์รูปและประเมินราคาให้
- ถ้าผู้ใช้ขอให้พาไปหน้าไหน เช่น "พาไปหน้าลงขาย" "เปิดกระเป๋าเงิน" "อยากถอนเงิน": intent = go ใส่ go.page จากรายการนี้: ${Object.entries(ASSISTANT_PAGES)
  .map(([key, p]) => `${key} = ${p.name}`)
  .join(", ")}
  ถ้าขอให้พาไปร้านของคนอื่น เช่น "พาไปร้านมายด์" "ไปร้าน ABC shop": intent = go ใส่ go.shop เป็นชื่อร้านตามที่พูด (ตัดคำว่า "ร้าน" ออก) reply บอกสั้นๆ ว่ากำลังพาไป
- เรื่องอื่น: intent = chat ตอบสั้นๆ จากข้อมูลนี้เท่านั้น: จ่ายผ่าน PromptPay หรือคอยน์ในระบบเท่านั้น เงินถูกกักไว้จนผู้ซื้อได้ของหรือครบ 72 ชั่วโมง ผู้ซื้อจ่ายเท่าราคาขาย ไม่มีค่าธรรมเนียมเพิ่ม ส่วนผู้ขายถูกหักค่าธรรมเนียม 5% จากยอดขายเมื่อขายสำเร็จ ถ้าไม่ได้ของหรือของไม่ตรงประกาศ เปิดเคสได้และได้เงินคืนเต็มจำนวน ทุกประกาศมีป้ายบอกว่าราคาเหมาะสมไหม อย่าโอนเงินนอกระบบ ถ้าไม่รู้ให้บอกตรงๆ

${CATEGORY_GUIDE}`;

// English mode (Settings → Language): the reply is spoken and shown in English; search words may stay Thai to match listings.
const ENGLISH_REPLY = `
ผู้ใช้เลือกภาษาอังกฤษ: เขียน reply เป็นภาษาอังกฤษทั้งหมด ไม่ต้องลงท้ายด้วยค่ะ ส่วน filters.keywords ใส่ทั้งคำไทยและอังกฤษ`;

async function claudeAssistant(messages: AssistantMessage[], system: string): Promise<AssistantTurn> {
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      ...FALLBACK,
      output_config: { effort: "low", format: betaZodOutputFormat(AssistantTurnSchema) },
      system,
      messages,
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) throw new Error("AI ไม่สามารถตอบข้อความนี้ได้");
    return response.parsed_output;
  } catch (err) {
    throw claudeError(err);
  }
}

export function assistantTurn(messages: AssistantMessage[], lang: "th" | "en" = "th"): Promise<AssistantTurn> {
  const system = lang === "en" ? ASSISTANT_PROMPT + ENGLISH_REPLY : ASSISTANT_PROMPT;
  return withProviders(
    () => claudeAssistant(messages, system),
    // Lite model first: a conversation needs quick answers.
    () =>
      geminiJson(
        [GEMINI_LITE_MODEL, GEMINI_MODEL],
        AssistantTurnSchema,
        messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        system,
        ThinkingLevel.LOW,
      ),
  );
}

// ─── Voice ──────────────────────────────────────────────────────────────────
// Natural Thai speech for the assistant; the browser's built-in Thai voices sound robotic.
// Each has its own small free daily quota (Flash-Lite: 10), so more models mean fewer replies in the
// browser's fallback voice. All speak as Aoede, a female voice.
const TTS_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"];

// shortcut: per server instance, so another instance may still try a used-up model once; fine at this traffic.
const ttsSkipUntil = new Map<string, number>();

// Streams the voice as raw 16-bit mono PCM, so playback can start on the first piece (~1s) instead of
// waiting for the whole clip (3-7s). A busy model fails before any audio arrives, so the next one is tried.
type Speech = { rate: number; chunks: AsyncGenerator<Buffer> };

// Gemini's voice first; once its small free quota is used up, Google Cloud Text-to-Speech (when its key is set),
// so the assistant keeps a natural voice instead of the browser's robotic one.
export async function speakThai(text: string): Promise<Speech> {
  const cloud = Boolean(process.env.GOOGLE_TTS_API_KEY);
  try {
    return await geminiSpeech(text, cloud);
  } catch (err) {
    if (!cloud || !(err instanceof AIBusyError || err instanceof AIUnavailableError)) throw err;
    return cloudSpeech(text);
  }
}

async function geminiSpeech(text: string, hasBackup: boolean): Promise<Speech> {
  if (!process.env.GEMINI_API_KEY) throw new AIUnavailableError("ยังไม่ได้ตั้งค่า GEMINI_API_KEY");
  let last: Error = new AIBusyError("AI มีคนใช้เยอะ ลองใหม่ในอีกสักครู่");
  // Skip models known to be out of quota, so every reply doesn't wait for the same refusal first.
  const ready = TTS_MODELS.filter((m) => (ttsSkipUntil.get(m) ?? 0) <= Date.now());
  if (!ready.length && hasBackup) throw last; // all used up: go straight to the backup voice
  for (const model of ready.length ? ready : TTS_MODELS) {
    try {
      const stream = await getGemini().models.generateContentStream({
        model,
        // Text only: the model reads any tone instruction aloud. The voice itself sets the tone.
        contents: [{ role: "user", parts: [{ text }] }],
        config: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } } },
      });
      const it = stream[Symbol.asyncIterator]();
      // Wait for the first audio, so a model that fails up front still falls through to the next one.
      let first = await it.next();
      let data = first.done ? undefined : first.value.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
      while (!first.done && !data?.data) {
        first = await it.next();
        data = first.done ? undefined : first.value.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
      }
      if (!data?.data) throw new Error("AI ไม่ได้ส่งเสียงกลับมา");
      const rate = Number(/rate=(\d+)/.exec(data.mimeType ?? "")?.[1] ?? 24000);
      const firstChunk = Buffer.from(data.data, "base64");
      async function* chunks() {
        yield firstChunk;
        for (let r = await it.next(); !r.done; r = await it.next()) {
          for (const p of r.value.candidates?.[0]?.content?.parts ?? []) if (p.inlineData?.data) yield Buffer.from(p.inlineData.data, "base64");
        }
      }
      return { rate, chunks: chunks() };
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) ttsSkipUntil.set(model, Date.now() + quotaWaitMs(err.message));
      last = geminiError(err, model);
      if (!(last instanceof AIBusyError)) throw last;
    }
  }
  throw last;
}

// Google Cloud Text-to-Speech, the same Aoede voice (Chirp 3 HD). Not streamed, but it answers in about a second.
// Thai text gets the Thai voice; English mode's replies get the English one.
async function cloudSpeech(text: string): Promise<Speech> {
  const lang = /[฀-๿]/.test(text) ? "th-TH" : "en-US";
  // If the Chirp voice isn't offered for the language, let Google pick its default female voice.
  for (const voice of [{ languageCode: lang, name: `${lang}-Chirp3-HD-Aoede` }, { languageCode: lang, ssmlGender: "FEMALE" }]) {
    const res = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": process.env.GOOGLE_TTS_API_KEY! },
      body: JSON.stringify({ input: { text }, voice, audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: 24000 } }),
    });
    if (res.ok) {
      const pcm = pcmFromWav(Buffer.from(((await res.json()) as { audioContent: string }).audioContent, "base64"));
      return { rate: 24000, chunks: (async function* () { yield pcm; })() };
    }
    const message = (await res.text()).slice(0, 200);
    console.warn(`Cloud TTS ${voice.name ?? "default"} failed (${res.status}):`, message);
    if (res.status === 429) throw new AIBusyError("เสียง AI มีคนใช้เยอะ ลองใหม่ในอีกสักครู่");
    if (res.status !== 400) throw new AIUnavailableError("คีย์ GOOGLE_TTS_API_KEY ใช้ไม่ได้ หรือยังไม่ได้เปิด Text-to-Speech API");
  }
  throw new AIUnavailableError("ไม่มีเสียงภาษานี้ใน Google Cloud Text-to-Speech");
}


// ─── Extra photos ───────────────────────────────────────────────────────────
// Only the first photo is scanned, so each extra photo is checked to show the same item and nothing banned.
const ExtraCheckSchema = z.object({
  photos: z.array(z.object({ ok: z.boolean(), reason: z.string().describe("ถ้า ok=false: เหตุผลสั้นๆ ภาษาไทย เช่น เป็นสินค้าคนละชิ้น เป็นภาพหน้าจอ มีบัตรประชาชน") })),
});

export async function checkExtraPhotos(title: string, photos: { data: string; mediaType: string }[]) {
  const prompt = `ผู้ขายลงขาย "${title}" รูปแรกคือรูปหลักของสินค้า (ถ้ามี) ตรวจรูปที่เหลือทีละรูปตามลำดับ ตอบ photos หนึ่งรายการต่อรูปที่ตรวจ:
ok=true ถ้าเป็นสินค้าชิ้นเดียวกันในมุมอื่น ด้านหลัง ป้ายยี่ห้อ กล่อง อุปกรณ์ที่มากับสินค้า หรือตำหนิ
ok=false ถ้าเป็นของคนละชิ้น ภาพหน้าจอหรือภาพที่ไม่เกี่ยวข้อง มีบัตรประชาชนหรือข้อมูลส่วนตัว หรือของที่ห้ามขาย (ยา อาหารเสริม แอลกอฮอล์ บุหรี่ อาวุธ สัตว์ บัญชีเกม ของปลอม)`;
  const out = await geminiJson(
    [GEMINI_LITE_MODEL, GEMINI_MODEL, GEMINI_BACKUP_MODEL],
    ExtraCheckSchema,
    [{ role: "user", parts: [...photos.map((p) => ({ inlineData: { mimeType: p.mediaType, data: p.data } })), { text: prompt }] }],
    undefined,
    ThinkingLevel.LOW,
  );
  return out.photos;
}
