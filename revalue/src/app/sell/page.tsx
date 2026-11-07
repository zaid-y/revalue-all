"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AssistantTurn, DetectedItem, NotProduct, ScannedItem } from "@/lib/ai";
import { HOLD_HOURS } from "@/lib/config";
import { FEE_PERCENT, sellerFee } from "@/lib/fees";
import { createListing, useUser } from "@/lib/data";
import { checkExtraPhotos, cropDataUrl, toResizedDataUrl } from "@/lib/image";
import { CATEGORIES, formatBaht, type Category } from "@/lib/listings";
import { MAX_PHOTOS } from "@/lib/photos";
import { getSupabase } from "@/lib/supabase/client";
import { useVerified } from "@/lib/community";
import Breadcrumb from "@/components/Breadcrumb";
import { SellGate } from "@/components/VerifyGate";
import { VOICE_PHOTO_EVENT, VOICE_SCAN_DONE_EVENT, VOICE_SELL_KEY, voicePhoto } from "@/components/VoiceAssistant";
import { NUMBER_FIELD, amountInput } from "@/lib/inputRules";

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
const FLOW = ["ถ่ายรูป", "ตรวจและแก้ประกาศ", "โพสต์"];

// Everything the seller can edit for one detected item before posting.
type Draft = {
  item: ScannedItem;
  title: string;
  description: string;
  category: Category;
  condition: string;
  price: string;
  photo: string | null; // cropped (or seller-chosen) photo as a data URL
  extras?: string[]; // more angles, as data URLs (up to MAX_PHOTOS - 1)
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

function readSpoken(): AssistantTurn["sell"] {
  try {
    return JSON.parse(sessionStorage.getItem(VOICE_SELL_KEY) ?? "null");
  } catch {
    return null;
  }
}

// The voice assistant speaks this and adds it to its chat.
const sayToVoice = (text: string) => window.dispatchEvent(new CustomEvent(VOICE_SCAN_DONE_EVENT, { detail: text }));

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
  const [checkingPhotos, setCheckingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null); // shown next to the photos, where the seller is looking
  const [justPosted, setJustPosted] = useState<{ id: string; title: string } | null>(null);
  const { user } = useUser();
  // Only verified sellers may list items.
  const { verified, request, ready: verifyReady } = useVerified(user?.id);
  const dbReady = Boolean(getSupabase());
  // Details said to the voice assistant, applied to the first item after the scan.
  const [spoken, setSpoken] = useState<AssistantTurn["sell"]>(null);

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

  const onFile = async (file: File | undefined, fromVoice = false) => {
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
      // A too-large photo or a server hiccup can come back as a plain-text page, not JSON.
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? (res.status === 413 ? "รูปใหญ่เกินไป ลองรูปที่เล็กลง" : "วิเคราะห์รูปไม่สำเร็จ ลองใหม่อีกครั้ง"));
      const items: ScannedItem[] = data.items ?? [];
      // Things the AI saw but won't list: a person, a pet, an ID card, a banned item, with the reason.
      const skipped = ((data.notProducts ?? []) as NotProduct[]).map((n) => `${n.what} (${n.reason})`).join(" · ");
      if (!items.length)
        throw new Error(skipped ? `รูปนี้ไม่มีสินค้าที่ลงขายได้: ${skipped}` : "AI ไม่พบสิ่งของที่ขายได้ในรูปนี้ ลองถ่ายให้ชัดขึ้น หรือถ่ายทีละชิ้น");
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
      // Read from storage, not state: this can run from the hand-off effect before state updates.
      const said = readSpoken();
      if (said) {
        const d = next[0];
        next[0] = {
          ...d,
          title: said.title && !d.title.includes(said.title) ? said.title : d.title,
          description: said.description ? `${said.description}\n\n${d.description}` : d.description,
          condition: said.condition ?? d.condition,
          price: said.price ? String(said.price) : d.price,
        };
        setSpoken(null);
        try {
          sessionStorage.removeItem(VOICE_SELL_KEY);
        } catch {}
      }
      setDrafts(next);
      setSelected(0);
      setNotice(data.demo ? `โหมดตัวอย่าง: ${data.notice} จึงแสดงผลตัวอย่างแทนการวิเคราะห์รูปจริง` : skipped ? `AI ข้ามสิ่งที่ไม่ใช่สินค้า: ${skipped}` : null);
      if (fromVoice) {
        const first = items[0];
        const asked = Number(next[0].price);
        const verdict =
          asked > first.priceHigh ? "ราคาที่ตั้งสูงกว่าตลาดนิดนึง ลดลงหน่อยจะขายง่ายขึ้นค่ะ" : asked < first.priceFast ? "ราคาที่ตั้งถูกกว่าตลาด ขายออกเร็วแน่นอนค่ะ" : "ราคาที่ตั้งเหมาะสมค่ะ";
        sayToVoice(
          `AI ดูรูปแล้ว${items.length > 1 ? ` เจอ ${items.length} ชิ้น ชิ้นแรกคือ` : " เป็น"} ${first.title} ราคาตลาดประมาณ ${formatBaht(first.priceFast)} ถึง ${formatBaht(first.priceHigh)} บาท ตั้งไว้ ${formatBaht(asked)} บาท ${verdict} ตรวจรายละเอียดแล้วกดลงขายได้เลยค่ะ`,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
      if (fromVoice) sayToVoice(e instanceof Error ? e.message : "วิเคราะห์รูปไม่สำเร็จ ลองใหม่อีกครั้งค่ะ");
    } finally {
      setLoading(false);
    }
  };

  const cur = drafts[selected];
  const update = (patch: Partial<Draft>) => setDrafts((ds) => ds.map((d, i) => (i === selected ? { ...d, ...patch } : d)));
  const total = drafts.reduce((s, d) => s + d.item.priceMid, 0);
  const price = Math.round(Number(cur?.price));
  const priceValid = Number.isFinite(price) && price >= 20 && price <= 200000;

  // Spoken details and the photo taken in the voice assistant; it also fires the event when this page is already open.
  useEffect(() => {
    const take = () => {
      setSpoken(readSpoken());
      const file = voicePhoto.file;
      voicePhoto.file = null; // once, even when dev mode runs effects twice
      if (file) onFile(file, true);
    };
    take();
    window.addEventListener(VOICE_PHOTO_EVENT, take);
    return () => window.removeEventListener(VOICE_PHOTO_EVENT, take);
  }, []);

  const replacePhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    setCheckingPhotos(true);
    try {
      const url = await toResizedDataUrl(file, 1200);
      // The new main photo must still show the scanned item.
      const { passed, message } = await checkExtraPhotos(cur?.title ?? "", cur?.photo, [url]);
      if (passed.length) update({ photo: url });
      if (message) setPhotoError(message);
    } catch (e) {
      setPhotoError((e as Error).message);
    } finally {
      setCheckingPhotos(false);
    }
  };

  const extras = cur?.extras ?? [];
  const roomLeft = MAX_PHOTOS - 1 - extras.length;

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setPhotoError(null);
    const picked = Array.from(files).slice(0, roomLeft);
    setCheckingPhotos(true);
    try {
      const urls = await Promise.all(picked.map((f) => toResizedDataUrl(f, 1200)));
      const { passed, message } = await checkExtraPhotos(cur?.title ?? "", cur?.photo, urls);
      update({ extras: [...extras, ...passed].slice(0, MAX_PHOTOS - 1) });
      if (message) setPhotoError(message);
      else if (files.length > picked.length) setPhotoError(`ใส่ได้สูงสุด ${MAX_PHOTOS} รูปต่อชิ้น`);
    } catch (e) {
      setPhotoError((e as Error).message);
    } finally {
      setCheckingPhotos(false);
    }
  };
  const removeExtra = (i: number) => update({ extras: extras.filter((_, j) => j !== i) });
  // Swap an extra photo with the main one (the main photo is the one shown on cards).
  const makeMain = (i: number) => {
    if (!cur?.photo) return update({ photo: extras[i], extras: extras.filter((_, j) => j !== i) });
    update({ photo: extras[i], extras: extras.map((u, j) => (j === i ? cur.photo! : u)) });
  };

  const post = async () => {
    if (!cur || !priceValid) return;
    if (!user) {
      saveState({ preview: preview ?? "", drafts, selected, notice });
      router.push("/login?next=/sell");
      return;
    }
    if (!verified) {
      setError("ยืนยันตัวตนก่อนลงขาย");
      return;
    }
    setPosting(true);
    setError(null);
    try {
      const photo = cur.photo ? await (await fetch(cur.photo)).blob() : null;
      const extraPhotos = photo ? await Promise.all((cur.extras ?? []).map(async (u) => (await fetch(u)).blob())) : [];
      const id = await createListing(
        {
          title: cur.title.trim(),
          description: cur.description.trim(),
          category: cur.category,
          condition: cur.condition,
          price,
          marketLow: cur.item.priceFast,
          marketHigh: cur.item.priceHigh,
          sig: cur.item.sig ?? "",
          photo,
          extraPhotos,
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
  const step = allPosted ? 3 : drafts.length ? 2 : 1;

  // Signed in but not verified: no selling yet. (Guests can still try a scan; posting asks them to sign in.)
  if (user && !verifyReady) return <main className="min-h-[60vh]" />;
  if (user && !verified) return <SellGate request={request} />;

  return (
    <main className="pb-16">
      <div className="page-width flex flex-col gap-8 pt-8">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Breadcrumb items={[{ label: "ลงขาย" }]} />
            <h1 className="type-h1">ลงขายด้วยรูปเดียว</h1>
            {spoken && (
              <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm">
                <b>รายละเอียดจากเสียง:</b>{" "}
                {[spoken.title, spoken.description, spoken.condition, spoken.price && `${formatBaht(spoken.price)} บาท`].filter(Boolean).join(" · ")}
                <br />
                <span className="text-fg-muted">ถ่ายรูปของชิ้นนี้ แล้วระบบจะใส่รายละเอียดเหล่านี้ให้</span>
              </p>
            )}
            <p className="max-w-[640px] text-fg-muted">
              ถ่ายของชิ้นเดียว หรือทั้งตู้ AI แยกทุกชิ้น ตัดรูปให้แต่ละชิ้น ประเมินราคา และเขียนประกาศให้ ลองสแกนได้เลยไม่ต้องสมัคร
            </p>
          </div>
          <ol aria-label="ขั้นตอน" data-tour="sell-steps" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {FLOW.map((label, i) => {
              const n = i + 1;
              const state = n < step ? "done" : n === step ? "current" : "todo";
              return (
                <li key={label} aria-current={state === "current" ? "step" : undefined} className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                      state === "todo" ? "border border-line-strong text-fg-muted" : "bg-inverse text-on-inverse"
                    }`}
                  >
                    {state === "done" ? "✓" : n}
                  </span>
                  <span className={state === "todo" ? "text-fg-muted" : "font-medium"}>{label}</span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="grid-12 items-start gap-y-8">
          <section aria-label="รูปที่สแกน" data-tour="sell-photo" className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-5">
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
              className={`relative flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl text-center transition-colors ${
                preview ? "bg-surface" : "border-2 border-dashed border-line-strong bg-surface hover:border-fg"
              }`}
            >
              {preview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="รูปที่อัปโหลด" className={`max-h-80 w-full object-contain transition ${loading ? "brightness-90" : ""}`} />
                  {loading && <span className="scan-line" aria-hidden="true" />}
                </>
              ) : (
                <>
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-inverse text-on-inverse">
                    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                      <circle cx="12" cy="13" r="3.5" />
                    </svg>
                  </span>
                  <span className="mt-1 font-semibold">ถ่ายรูป หรือเลือกรูปจากเครื่อง</span>
                  <span className="max-w-[300px] text-sm text-fg-muted">ถ่ายทั้งตู้ในรูปเดียวก็ได้ · แสงสว่าง เห็นของชัด จะได้ราคาแม่นขึ้น</span>
                </>
              )}
            </label>
            {preview && !loading && (
              <button type="button" className="btn-outline" onClick={() => fileRef.current?.click()}>
                สแกนรูปใหม่
              </button>
            )}

            <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
              {loading && (
                <p className="flex items-center gap-2 font-semibold">
                  <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
                  {SCAN_STEPS[scanStep]}
                </p>
              )}
              {error && <p className="tone-warn rounded-lg bg-surface p-4 text-sm">{error}</p>}
              {notice && <p className="rounded-lg bg-surface p-4 text-sm">{notice}</p>}
              {justPosted && (
                <p className="rounded-lg bg-surface p-4 text-sm">
                  <span className="tone-fair font-semibold">โพสต์ “{justPosted.title}” แล้ว</span> ·{" "}
                  <Link href={`/product/${justPosted.id}`} className="font-semibold underline underline-offset-2">
                    ดูประกาศ
                  </Link>
                </p>
              )}
            </div>

            {drafts.length > 0 && (
              <>
                <div className="flex items-baseline justify-between gap-2 border-t border-line pt-4">
                  <span className="text-fg-muted">พบ {drafts.length} ชิ้น · มูลค่ารวมประมาณ</span>
                  <span className="text-2xl font-semibold">฿{formatBaht(total)}</span>
                </div>
                <div role="listbox" aria-label="เลือกชิ้นที่จะลงขาย" className="flex flex-col gap-2">
                  {drafts.map((d, i) => (
                    <button
                      key={i}
                      type="button"
                      role="option"
                      aria-selected={i === selected}
                      onClick={() => {
                        setSelected(i);
                        setPhotoError(null); // the message was about the other item's photos
                      }}
                      className={`flex min-h-16 items-center gap-2 rounded-xl border p-2 pr-4 text-left transition-colors ${
                        i === selected ? "border-fg bg-surface" : "border-line hover:border-fg"
                      }`}
                    >
                      {d.photo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={d.photo} alt="" className="h-12 w-12 flex-none rounded-lg bg-surface object-cover" />
                      )}
                      <span className="min-w-0 flex-1 truncate font-medium">{d.item.name}</span>
                      {d.postedId ? (
                        <span className="tone-fair text-sm font-semibold">โพสต์แล้ว</span>
                      ) : (
                        <span className="font-semibold">~฿{formatBaht(d.item.priceMid)}</span>
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          <section aria-label="ตรวจประกาศ" data-tour="sell-review" className="col-span-full flex min-w-0 flex-col gap-6 lg:col-span-7">
            {!cur ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 rounded-2xl border border-line p-8 text-center">
                <span className="type-h3">{loading ? "AI กำลังทำงาน…" : "ประกาศจะขึ้นตรงนี้"}</span>
                <span className="text-fg-muted">อัปโหลดรูปก่อน แล้ว AI จะเขียนประกาศและตั้งราคาให้</span>
              </div>
            ) : allPosted ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-2xl border border-line p-8 text-center">
                <span className="type-h2">โพสต์ครบทุกชิ้นแล้ว 🎉</span>
                <div className="flex flex-wrap justify-center gap-4">
                  <Link href="/my-listings" className="btn-solid">
                    ดูประกาศของฉัน
                  </Link>
                  <button type="button" className="btn-outline" onClick={() => fileRef.current?.click()}>
                    สแกนรูปใหม่
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <h2 className="type-h2">{cur.postedId ? "ชิ้นนี้โพสต์แล้ว" : "AI เขียนประกาศให้แล้ว ตรวจและแก้ได้"}</h2>
                  <span className={`tone-${CONFIDENCE[cur.item.confidence].tone} text-sm font-semibold`}>{CONFIDENCE[cur.item.confidence].label}</span>
                </div>

                <div className="flex flex-wrap gap-6">
                  <div className="flex flex-none flex-col items-center gap-2">
                    {cur.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cur.photo} alt={`รูปประกาศ ${cur.title}`} className="h-40 w-40 rounded-xl bg-surface object-cover" />
                    ) : (
                      <div className="flex h-40 w-40 items-center justify-center rounded-xl bg-surface text-sm text-fg-muted">ไม่มีรูป</div>
                    )}
                    <label className="cursor-pointer text-sm font-medium underline underline-offset-2">
                      เปลี่ยนรูปชิ้นนี้
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          replacePhoto(e.target.files?.[0]);
                          e.target.value = ""; // so picking the same file again still works
                        }}
                      />
                    </label>
                    {preview && cur.photo !== preview && (
                      <button type="button" className="text-sm text-fg-muted underline underline-offset-2 hover:text-fg" onClick={() => update({ photo: preview })}>
                        ใช้รูปเต็ม
                      </button>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-4">
                    <label className="flex flex-col gap-2">
                      <span className="text-sm font-medium">ชื่อประกาศ</span>
                      <input className="field" maxLength={120} value={cur.title} onChange={(e) => update({ title: e.target.value })} />
                    </label>
                    <div className="grid grid-cols-2 gap-4">
                      <label className="flex min-w-0 flex-col gap-2">
                        <span className="text-sm font-medium">หมวด</span>
                        <select className="field" value={cur.category} onChange={(e) => update({ category: e.target.value as Category })}>
                          {CATEGORIES.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                      <label className="flex min-w-0 flex-col gap-2">
                        <span className="text-sm font-medium">สภาพ</span>
                        <select className="field" value={cur.condition} onChange={(e) => update({ condition: e.target.value })}>
                          {CONDITIONS.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                </div>

                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-medium">
                    รูปเพิ่มเติม{" "}
                    <span className="font-normal text-fg-muted">
                      ({1 + extras.length}/{MAX_PHOTOS} รูป · ถ่ายหลายมุม ด้านหลัง ป้ายยี่ห้อ และตำหนิ ผู้ซื้อจะมั่นใจขึ้น)
                    </span>
                  </legend>
                  <ul className="flex flex-wrap gap-4">
                    {extras.map((u, i) => (
                      <li key={i} className="relative">
                        <button
                          type="button"
                          onClick={() => makeMain(i)}
                          title="ใช้เป็นรูปหลัก"
                          aria-label={`รูปที่ ${i + 2}: กดเพื่อใช้เป็นรูปหลัก`}
                          className="block overflow-hidden rounded-xl border border-line hover:border-fg"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={u} alt="" className="h-20 w-20 bg-surface object-cover" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeExtra(i)}
                          aria-label={`ลบรูปที่ ${i + 2}`}
                          className="absolute -top-3 -right-3 flex h-11 w-11 items-center justify-center"
                        >
                          <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-inverse text-on-inverse">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                              <path d="M6 6l12 12M18 6L6 18" />
                            </svg>
                          </span>
                        </button>
                      </li>
                    ))}
                    {roomLeft > 0 && (
                      <li>
                        <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong text-xs font-medium text-fg-muted hover:border-fg hover:text-fg has-[:focus-visible]:outline-2">
                          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <path d="M12 5v14M5 12h14" />
                          </svg>
                          เพิ่มรูป
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                            multiple
                            className="sr-only"
                            onChange={(e) => {
                              addPhotos(e.target.files);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </li>
                    )}
                  </ul>
                  {extras.length > 0 && <p className="text-xs text-fg-muted">กดที่รูปเพื่อใช้เป็นรูปหลัก (รูปที่โชว์ในหน้าแรก)</p>}
                  <p aria-live="polite" className="text-sm">
                    {checkingPhotos ? <span className="text-fg-muted">AI กำลังตรวจว่ารูปเป็นสินค้าชิ้นนี้…</span> : photoError && <span className="tone-warn">{photoError}</span>}
                  </p>
                </fieldset>

                <label className="flex flex-col gap-2">
                  <span className="text-sm font-medium">
                    รายละเอียด <span className="font-normal text-fg-muted">(บอกตำหนิตามจริง ผู้ซื้อจะไว้ใจมากขึ้น)</span>
                  </span>
                  <textarea
                    className="field min-h-28 py-4"
                    maxLength={1000}
                    value={cur.description}
                    onChange={(e) => update({ description: e.target.value })}
                  />
                </label>

                <div className="flex flex-col gap-4 rounded-2xl border border-line p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <label htmlFor="price" className="font-semibold">
                      ราคาขาย
                    </label>
                    <span className="text-sm text-fg-muted">
                      ช่วงที่น่าจะขายได้ ฿{formatBaht(cur.item.priceFast)}–฿{formatBaht(cur.item.priceHigh)} (AI ประมาณการ)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="price"
                      className="field w-44 text-2xl font-semibold"
                      {...NUMBER_FIELD}
                      value={cur.price}
                      onChange={(e) => update({ price: amountInput(e.target.value) })}
                    />
                    <span className="text-lg">บาท</span>
                  </div>
                  {priceValid && (
                    <p className="text-sm">
                      คุณจะได้รับ <b>฿{formatBaht(Number(cur.price) - sellerFee(Number(cur.price)))}</b>{" "}
                      <span className="text-fg-muted">
                        หลังหักค่าธรรมเนียม {FEE_PERCENT}% (฿{formatBaht(sellerFee(Number(cur.price)))}) เมื่อขายสำเร็จ ผู้ซื้อจ่ายเท่าราคาขาย
                      </span>
                    </p>
                  )}
                  <div role="group" aria-label="ราคาที่แนะนำ" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1 sm:rounded-full">
                    {STRATEGIES.map((s) => {
                      const on = cur.price === String(cur.item[s.id]);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => update({ price: String(cur.item[s.id]) })}
                          className={`min-h-11 rounded-xl px-2 text-sm transition-colors sm:rounded-full ${on ? "bg-inverse font-semibold text-on-inverse" : "hover:bg-surface-strong"}`}
                        >
                          {s.label} · ฿{formatBaht(cur.item[s.id])}
                        </button>
                      );
                    })}
                  </div>
                  {!priceValid && <p className="tone-warn text-sm">ราคาต้องอยู่ระหว่าง 20–200,000 บาท</p>}
                </div>

                <p className="flex gap-4 rounded-lg bg-surface p-4 text-sm">
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-1 flex-none">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 11v5M12 7.5v.5" />
                  </svg>
                  <span>
                    เมื่อขายได้ ต้องถ่ายวิดีโอตอนแพ็กของ เพื่อคุ้มครองคุณถ้ามีเคลม · ได้เงินเมื่อผู้ซื้อยืนยันรับของ หรือหลัง {HOLD_HOURS} ชม.
                  </span>
                </p>

                <div className="flex flex-col gap-2">
                  {!dbReady && <p className="text-sm text-fg-muted">โหมดตัวอย่าง: ต้องเชื่อมต่อฐานข้อมูลก่อนจึงโพสต์ได้ (ดู SETUP.md)</p>}
                  <button
                    type="button"
                    className="btn-solid min-h-16 w-full text-base disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={post}
                    disabled={!dbReady || posting || Boolean(cur.postedId) || !priceValid || cur.title.trim().length < 3}
                  >
                    {cur.postedId ? "ลงขายชิ้นนี้แล้ว" : posting ? "กำลังลงขาย…" : user ? "ลงขายชิ้นนี้" : "เข้าสู่ระบบเพื่อลงขาย"}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
