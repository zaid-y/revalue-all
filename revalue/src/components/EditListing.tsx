"use client";

import { useEffect, useRef, useState } from "react";
import { editMyListing, useUser } from "@/lib/data";
import { checkExtraPhotos, toResizedDataUrl } from "@/lib/image";
import { CATEGORIES, formatBaht, type Category, type Listing } from "@/lib/listings";
import { MAX_PHOTOS } from "@/lib/photos";
import { useExtraPhotoSet } from "./ProductGallery";
import { NUMBER_FIELD, amountInput } from "@/lib/inputRules";

const CONDITIONS = ["ดีมาก", "ดี", "พอใช้"];

// Edit every part of the seller's own listing: photos, title, category, condition, details and price.
// Opened from "ประกาศของฉัน" and from the product page. Closes with ✕, ยกเลิก or Escape.
export default function EditListingDialog({ listing, onClose, onSaved }: { listing: Listing; onClose: () => void; onSaved: () => void }) {
  const { user } = useUser();
  // Photo changes wait until every current photo is found; editing a half-loaded set would delete the rest on save.
  const { urls: extras, done: photosLoaded } = useExtraPhotoSet(listing.photoUrl);
  const [title, setTitle] = useState(listing.title);
  const [description, setDescription] = useState(listing.description);
  const [category, setCategory] = useState<Category>(listing.category);
  const [condition, setCondition] = useState(listing.condition);
  const [price, setPrice] = useState(String(listing.price));
  // null = photos untouched (the current set shows); an array once the seller changes something.
  const [photos, setPhotos] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const current = photos ?? [...(listing.photoUrl ? [listing.photoUrl] : []), ...extras];
  const room = MAX_PHOTOS - current.length;
  const photosLocked = !photosLoaded && photos === null;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("input, select, textarea")?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", key);
    };
    // Runs once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length || photosLocked) return;
    setError(null);
    setChecking(true);
    try {
      const urls = await Promise.all(Array.from(files).slice(0, room).map((f) => toResizedDataUrl(f, 1200)));
      const { passed, message } = await checkExtraPhotos(title, current[0], urls);
      setPhotos([...current, ...passed]);
      if (message) setError(message);
      else if (files.length > room) setError(`ใส่ได้สูงสุด ${MAX_PHOTOS} รูป`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setChecking(false);
    }
  };
  const removePhoto = (i: number) => !photosLocked && setPhotos(current.filter((_, j) => j !== i));
  const makeMain = (i: number) => !photosLocked && setPhotos([current[i], ...current.filter((_, j) => j !== i)]);

  const n = Math.round(Number(price));
  const priceOk = Number.isFinite(n) && n >= 20 && n <= 200000;
  const titleOk = title.trim().length >= 3;

  const save = async () => {
    if (!user || !priceOk || !titleOk) return;
    setSaving(true);
    setError(null);
    try {
      await editMyListing(listing, user.id, {
        title: title.trim(),
        description: description.trim(),
        category,
        condition,
        price: n,
        photos: photos ?? undefined,
      });
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-title"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-page text-fg shadow-[0_24px_60px_rgba(0,0,0,0.3)] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <h2 id="edit-title" className="type-h3">
            แก้ไขประกาศ
          </h2>
          <button type="button" onClick={onClose} aria-label="ปิด" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <form
          id="edit-form"
          className="flex flex-col gap-6 overflow-y-auto px-6 py-6"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <fieldset className="flex flex-col gap-2" disabled={photosLocked} aria-busy={photosLocked}>
            <legend className="mb-2 text-sm font-medium">
              รูปสินค้า{" "}
              <span className="font-normal text-fg-muted">
                ({current.length}/{MAX_PHOTOS} · รูปแรกคือรูปหลัก กดที่รูปเพื่อตั้งเป็นรูปหลัก)
              </span>
            </legend>
            <ul className="flex flex-wrap gap-4">
              {current.map((src, i) => (
                <li key={src} className="relative">
                  <button
                    type="button"
                    onClick={() => makeMain(i)}
                    aria-label={i === 0 ? "รูปหลัก" : `รูปที่ ${i + 1}: กดเพื่อตั้งเป็นรูปหลัก`}
                    className={`block overflow-hidden rounded-xl border-2 ${i === 0 ? "border-fg" : "border-line hover:border-fg"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-20 w-20 bg-surface object-cover" />
                    {i === 0 && <span className="absolute bottom-1 left-1 rounded-full bg-inverse px-2 text-xs text-on-inverse">หลัก</span>}
                  </button>
                  <button type="button" onClick={() => removePhoto(i)} aria-label={`ลบรูปที่ ${i + 1}`} className="absolute -top-3 -right-3 flex h-11 w-11 items-center justify-center">
                    <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-inverse text-on-inverse">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </span>
                  </button>
                </li>
              ))}
              {room > 0 && (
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
          </fieldset>

          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">ชื่อประกาศ</span>
            <input className="field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
            {!titleOk && <span className="tone-warn text-sm">ชื่อต้องมีอย่างน้อย 3 ตัวอักษร</span>}
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-2">
              <span className="text-sm font-medium">หมวด</span>
              <select className="field" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-2">
              <span className="text-sm font-medium">สภาพ</span>
              <select className="field" value={condition} onChange={(e) => setCondition(e.target.value)}>
                {CONDITIONS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">
              รายละเอียด <span className="font-normal text-fg-muted">(บอกตำหนิตามจริง ผู้ซื้อจะไว้ใจมากขึ้น)</span>
            </span>
            <textarea className="field min-h-28 py-4" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>

          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">ราคาขาย (บาท)</span>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <input className="field w-44 text-xl font-semibold" {...NUMBER_FIELD} value={price} onChange={(e) => setPrice(amountInput(e.target.value))} />
              <span className="text-sm text-fg-muted">
                ราคาตลาด ฿{formatBaht(listing.marketLow)}–฿{formatBaht(listing.marketHigh)} (AI ประมาณการ)
              </span>
            </span>
            {!priceOk && <span className="tone-warn text-sm">ราคาต้องอยู่ระหว่าง 20–200,000 บาท</span>}
          </label>

          {photosLocked && <p className="text-sm text-fg-muted">กำลังโหลดรูปทั้งหมด…</p>}
          {checking && <p aria-live="polite" className="text-sm text-fg-muted">AI กำลังตรวจว่ารูปเป็นสินค้าชิ้นนี้…</p>}
          {error && (
            <p role="alert" className="tone-warn rounded-lg bg-surface p-4 text-sm">
              {error}
            </p>
          )}
        </form>

        <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
          <button type="button" className="btn-outline" onClick={onClose}>
            ยกเลิก
          </button>
          <button type="submit" form="edit-form" className="btn-solid disabled:cursor-not-allowed disabled:opacity-40" disabled={saving || checking || !priceOk || !titleOk}>
            {saving ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </div>
      </div>
    </div>
  );
}
