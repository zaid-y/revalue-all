"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { DetectedItem } from "@/lib/ai";
import { createListing, useUser } from "@/lib/data";
import { cropDataUrl, toResizedDataUrl } from "@/lib/image";
import { CATEGORIES, formatBaht, type Category } from "@/lib/listings";
import { getSupabase } from "@/lib/supabase/client";

type Strategy = "priceFast" | "priceMid" | "priceHigh";
const STRATEGIES: { id: Strategy; label: string }[] = [
  { id: "priceFast", label: "ขายเร็ว" },
  { id: "priceMid", label: "สมดุล" },
  { id: "priceHigh", label: "ราคาสูง" },
];
const CONDITIONS = ["ดีมาก", "ดี", "พอใช้"];
const CONFIDENCE: Record<DetectedItem["confidence"], { label: string; tone: string }> = {
  high: { label: "ความมั่นใจ: สูง", tone: "fair" },
  medium: { label: "ความมั่นใจ: กลาง", tone: "high" },
  low: { label: "ความมั่นใจ: ต่ำ — ลองเช็กราคาเองด้วย", tone: "warn" },
};
const SCAN_STEPS = ["กำลังดูรูป…", "กำลังแยกสิ่งของแต่ละชิ้น…", "กำลังประเมินราคามือสอง…", "กำลังเขียนประกาศ…"];

// Everything the seller can edit for one detected item before posting.
type Draft = {
  item: DetectedItem;
  title: string;
  description: string;
  category: Category;
  condition: string;
  price: string;
  photo: string | null; // cropped (or seller-chosen) photo as a data URL
  postedId?: string;
};

// Scan results survive the login redirect, so signing up doesn't throw the scan away.
const SAVE_KEY = "revalue.sellDraft";
type Saved = { preview: string; drafts: Draft[]; selected: number; notice: string | null };

function saveState(s: Saved) {
  try {
    sessionStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // Too big or storage blocked: the seller would have to scan again after logging in.
  }
}
function loadState(): Saved | null {
  try {
    const raw = sessionStorage.getItem(SAVE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

export default function SellPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [justPosted, setJustPosted] = useState<{ id: string; title: string } | null>(null);
  const { user } = useUser();
  const dbReady = Boolean(getSupabase());

  // Restore a scan saved before a login redirect.
  useEffect(() => {
    const saved = loadState();
    if (!saved) return;
    queueMicrotask(() => {
      setPreview(saved.preview);
      setDrafts(saved.drafts);
      setSelected(saved.selected);
      setNotice(saved.notice);
    });
  }, []);

  // Cycle the scanning status text while waiting for the AI.
  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => setScanStep((s) => Math.min(s + 1, SCAN_STEPS.length - 1)), 2200);
    return () => clearInterval(t);
  }, [loading]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    setJustPosted(null);
    setDrafts([]);
    setScanStep(0);
    setLoading(true);
    try {
      const dataUrl = await toResizedDataUrl(file);
      setPreview(dataUrl);
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "วิเคราะห์รูปไม่สำเร็จ");
      const items: DetectedItem[] = data.items ?? [];
      if (!items.length) throw new Error("AI ไม่พบสิ่งของที่ขายได้ในรูปนี้ ลองถ่ายให้ชัดขึ้น หรือถ่ายทีละชิ้น");
      // A single-item photo keeps the whole picture; several items get cropped apart.
      const photos = items.length === 1 ? [dataUrl] : await Promise.all(items.map((it) => cropDataUrl(dataUrl, it.box)));
      const next: Draft[] = items.map((item, i) => ({
        item,
        title: item.title,
        description: item.description,
        // The AI only answers with known categories; the fallback is for anything unexpected.
        category: (CATEGORIES as string[]).includes(item.category) ? (item.category as Category) : CATEGORIES[0],
        condition: item.condition,
        price: String(item.priceMid),
        photo: photos[i],
      }));
      setDrafts(next);
      setSelected(0);
      setNotice(data.demo ? `โหมดตัวอย่าง: ${data.notice} จึงแสดงผลตัวอย่างแทนการวิเคราะห์รูปจริง` : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setLoading(false);
    }
  };

  const cur = drafts[selected];
  const update = (patch: Partial<Draft>) => setDrafts((ds) => ds.map((d, i) => (i === selected ? { ...d, ...patch } : d)));
  const total = drafts.reduce((s, d) => s + d.item.priceMid, 0);
  const price = Math.round(Number(cur?.price));
  const priceValid = Number.isFinite(price) && price >= 20 && price <= 200000;

  const replacePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      update({ photo: await toResizedDataUrl(file, 1200) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const post = async () => {
    if (!cur || !priceValid) return;
    if (!user) {
      saveState({ preview: preview ?? "", drafts, selected, notice });
      router.push("/login?next=/sell");
      return;
    }
    setPosting(true);
    setError(null);
    try {
      const photo = cur.photo ? await (await fetch(cur.photo)).blob() : null;
      const id = await createListing(
        {
          title: cur.title.trim(),
          description: cur.description.trim(),
          category: cur.category,
          condition: cur.condition,
          price,
          marketLow: cur.item.priceFast,
          marketHigh: cur.item.priceHigh,
          photo,
        },
        user.id,
      );
      const after = drafts.map((d, i) => (i === selected ? { ...d, postedId: id } : d));
      setDrafts(after);
      setJustPosted({ id, title: cur.title });
      // Move straight on to the next item that hasn't been posted.
      const nextIndex = after.findIndex((d) => !d.postedId);
      if (nextIndex >= 0) setSelected(nextIndex);
      saveState({ preview: preview ?? "", drafts: after, selected: Math.max(nextIndex, 0), notice });
      if (nextIndex < 0) sessionStorage.removeItem(SAVE_KEY);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โพสต์ไม่สำเร็จ");
    } finally {
      setPosting(false);
    }
  };

  const allPosted = drafts.length > 0 && drafts.every((d) => d.postedId);

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[clamp(12px,3vw,32px)] pt-7 pb-14">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-[clamp(28px,4vw,44px)] leading-tight font-bold text-white">ลงขายด้วยรูปเดียว</h1>
        <p className="text-[#d5dce6]">ถ่ายของชิ้นเดียว หรือทั้งตู้ AI แยกทุกชิ้น ตัดรูปให้แต่ละชิ้น ประเมินราคา และเขียนประกาศให้ ลองสแกนได้เลยไม่ต้องสมัคร</p>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section aria-label="รูปที่สแกน" className="glass flex min-w-0 flex-[1_1_320px] flex-col gap-3.5 rounded-[28px] p-5">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            capture="environment"
            className="sr-only"
            id="photo"
            onChange={(e) => {
              onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <label
            htmlFor="photo"
            className="relative flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[22px] border-2 border-dashed border-gold-soft/60 bg-white/5 text-center text-white"
          >
            {preview ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="รูปที่อัปโหลด" className={`max-h-72 w-full object-contain transition ${loading ? "brightness-75" : ""}`} />
                {loading && <span className="scan-line" aria-hidden="true" />}
              </>
            ) : (
              <>
                <svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#f3c64a" strokeWidth="2" strokeLinejoin="round">
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                <span className="font-semibold">ถ่ายรูป หรือเลือกรูปจากเครื่อง</span>
                <span className="text-[13px] text-muted">ถ่ายทั้งตู้ในรูปเดียวก็ได้ · แสงสว่าง เห็นของชัด จะได้ราคาแม่นขึ้น</span>
              </>
            )}
          </label>
          {preview && !loading && (
            <button type="button" className="btn-glass" onClick={() => fileRef.current?.click()}>
              สแกนรูปใหม่
            </button>
          )}

          <div aria-live="polite" className="flex flex-col gap-2">
            {loading && <p className="font-semibold text-gold-soft">{SCAN_STEPS[scanStep]}</p>}
            {error && <p className="rounded-2xl bg-[rgba(255,120,100,0.15)] px-3.5 py-2.5 text-[#ffd6cf]">{error}</p>}
            {notice && <p className="rounded-2xl bg-[rgba(228,176,40,0.15)] px-3.5 py-2.5 text-sm text-[#f6e7b8]">{notice}</p>}
            {justPosted && (
              <p className="rounded-2xl bg-[rgba(110,220,140,0.14)] px-3.5 py-2.5 text-sm text-[#d9f3df]">
                โพสต์ “{justPosted.title}” แล้ว ·{" "}
                <Link href={`/product/${justPosted.id}`} className="font-semibold underline">
                  ดูประกาศ
                </Link>
              </p>
            )}
          </div>

          {drafts.length > 0 && (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[#d5dce6]">พบ {drafts.length} ชิ้น · มูลค่ารวมประมาณ</span>
                <span className="font-display text-2xl font-bold text-[#f3c64a]">{formatBaht(total)} บาท</span>
              </div>
              <div role="listbox" aria-label="เลือกชิ้นที่จะลงขาย" className="flex flex-col gap-2">
                {drafts.map((d, i) => (
                  <button
                    key={i}
                    type="button"
                    role="option"
                    aria-selected={i === selected}
                    onClick={() => setSelected(i)}
                    className={`flex min-h-14 items-center gap-3 rounded-2xl border p-2 pr-3.5 text-left ${
                      i === selected ? "border-gold-soft/60 bg-[rgba(228,176,40,0.2)] text-white" : "border-white/15 bg-white/5"
                    }`}
                  >
                    {d.photo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.photo} alt="" className="h-11 w-11 flex-none rounded-xl object-cover" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{d.item.name}</span>
                    {d.postedId ? <span className="badge badge-fair">โพสต์แล้ว</span> : <b>~{formatBaht(d.item.priceMid)}</b>}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section aria-label="ตรวจประกาศ" className="glass-strong flex min-w-0 flex-[999_1_440px] flex-col gap-3.5 rounded-[28px] p-5">
          {!cur ? (
            <div className="flex min-h-60 flex-col items-center justify-center gap-2 text-center text-muted">
              <span className="font-display text-xl text-white">{loading ? "AI กำลังทำงาน…" : "ประกาศจะขึ้นตรงนี้"}</span>
              <span>อัปโหลดรูปก่อน แล้ว AI จะเขียนประกาศและตั้งราคาให้</span>
            </div>
          ) : allPosted ? (
            <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-center">
              <span className="font-display text-2xl text-white">โพสต์ครบทุกชิ้นแล้ว 🎉</span>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Link href="/my-listings" className="btn-gold">
                  ดูประกาศของฉัน
                </Link>
                <button type="button" className="btn-glass" onClick={() => fileRef.current?.click()}>
                  สแกนรูปใหม่
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[22px] font-semibold text-white">
                  {cur.postedId ? "ชิ้นนี้โพสต์แล้ว" : "AI เขียนประกาศให้แล้ว ตรวจและแก้ได้"}
                </h2>
                <span className={`badge badge-${CONFIDENCE[cur.item.confidence].tone}`}>{CONFIDENCE[cur.item.confidence].label}</span>
              </div>

              <div className="flex flex-wrap gap-4">
                <div className="flex flex-none flex-col items-center gap-2">
                  {cur.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cur.photo} alt={`รูปประกาศ ${cur.title}`} className="h-36 w-36 rounded-2xl object-cover" />
                  ) : (
                    <div className="flex h-36 w-36 items-center justify-center rounded-2xl bg-white/10 text-xs text-muted">ไม่มีรูป</div>
                  )}
                  <label className="cursor-pointer text-xs text-gold-soft underline">
                    เปลี่ยนรูปชิ้นนี้
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => replacePhoto(e.target.files?.[0])} />
                  </label>
                  {preview && cur.photo !== preview && (
                    <button type="button" className="text-xs text-muted underline" onClick={() => update({ photo: preview })}>
                      ใช้รูปเต็ม
                    </button>
                  )}
                </div>

                <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] text-muted">ชื่อประกาศ</span>
                    <input className="field" maxLength={120} value={cur.title} onChange={(e) => update({ title: e.target.value })} />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[13px] text-muted">หมวด</span>
                      <select className="field" value={cur.category} onChange={(e) => update({ category: e.target.value as Category })}>
                        {CATEGORIES.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[13px] text-muted">สภาพ</span>
                      <select className="field" value={cur.condition} onChange={(e) => update({ condition: e.target.value })}>
                        {CONDITIONS.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] text-muted">รายละเอียด (บอกตำหนิตามจริง ผู้ซื้อจะไว้ใจมากขึ้น)</span>
                <textarea
                  className="field min-h-24 py-2.5"
                  maxLength={1000}
                  value={cur.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </label>

              <div className="glass-dark flex flex-col gap-2.5 rounded-[22px] p-4">
                <span className="text-[13px] text-[#d5dce6]">
                  ช่วงที่น่าจะขายได้ {formatBaht(cur.item.priceFast)}–{formatBaht(cur.item.priceHigh)} บาท (AI ประมาณการ)
                </span>
                <div className="flex items-center gap-3">
                  <label htmlFor="price" className="sr-only">
                    ราคาขาย (บาท)
                  </label>
                  <input
                    id="price"
                    className="field font-display w-40 text-2xl font-bold"
                    type="number"
                    inputMode="numeric"
                    min={20}
                    max={200000}
                    value={cur.price}
                    onChange={(e) => update({ price: e.target.value })}
                  />
                  <span className="text-lg text-white">บาท</span>
                </div>
                <div role="group" aria-label="ราคาที่แนะนำ" className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white/5 p-1">
                  {STRATEGIES.map((s) => {
                    const on = cur.price === String(cur.item[s.id]);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => update({ price: String(cur.item[s.id]) })}
                        className={`min-h-11 rounded-xl text-sm ${on ? "bg-white font-semibold text-navy" : "text-ink"}`}
                      >
                        {s.label} · {formatBaht(cur.item[s.id])}
                      </button>
                    );
                  })}
                </div>
                {!priceValid && <p className="text-sm text-[#ffb8aa]">ราคาต้องอยู่ระหว่าง 20–200,000 บาท</p>}
              </div>

              <p className="flex items-center gap-2.5 rounded-[18px] border border-gold-soft/40 bg-[rgba(228,176,40,0.14)] px-3.5 py-3 text-sm text-[#f6e7b8]">
                เมื่อขายได้ ต้องถ่ายวิดีโอตอนแพ็กของ เพื่อคุ้มครองคุณถ้ามีเคลม · ได้เงินเมื่อผู้ซื้อยืนยันรับของ หรือหลัง 72 ชม.
              </p>

              {!dbReady && <p className="text-sm text-muted">โหมดตัวอย่าง: ต้องเชื่อมต่อฐานข้อมูลก่อนจึงโพสต์ได้ (ดู SETUP.md)</p>}
              <button
                type="button"
                className="btn-gold min-h-[54px] text-lg"
                onClick={post}
                disabled={!dbReady || posting || Boolean(cur.postedId) || !priceValid || cur.title.trim().length < 3}
              >
                {cur.postedId ? "โพสต์ชิ้นนี้แล้ว" : posting ? "กำลังโพสต์…" : user ? "โพสต์บน ReValue" : "เข้าสู่ระบบเพื่อโพสต์"}
              </button>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
