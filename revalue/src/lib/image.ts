"use client";

export type Box = { x: number; y: number; w: number; h: number };

// Clamp an AI-estimated box (fractions 0–1) into the image and pad it a little,
// since the model's boxes are approximate. Falls back to the whole image if it's unusable.
export function normalizeBox(box: Box | undefined, pad = 0.06): Box {
  if (!box || ![box.x, box.y, box.w, box.h].every(Number.isFinite) || box.w <= 0.02 || box.h <= 0.02) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const x = Math.max(0, Math.min(1, box.x - pad));
  const y = Math.max(0, Math.min(1, box.y - pad));
  const right = Math.max(x, Math.min(1, box.x + box.w + pad));
  const bottom = Math.max(y, Math.min(1, box.y + box.h + pad));
  return { x, y, w: right - x, h: bottom - y };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("load failed"));
    img.src = src;
  });
}

// Shrink the photo before upload: faster, cheaper, and under the API size limit.
// Throws a Thai message if the browser can't decode it (e.g. HEIC outside Safari).
export async function toResizedDataUrl(file: File, maxSide = 1600): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("เปิดรูปนี้ไม่ได้ ลองถ่ายใหม่ หรือเลือกรูปแบบ JPG/PNG (รูป HEIC จาก iPhone บางรูปเปิดไม่ได้)");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

// Crop one item out of the scanned photo, as a JPEG data URL.
export async function cropDataUrl(src: string, box: Box): Promise<string> {
  const img = await loadImage(src);
  const b = normalizeBox(box);
  const sx = Math.round(b.x * img.naturalWidth);
  const sy = Math.round(b.y * img.naturalHeight);
  const sw = Math.max(1, Math.round(b.w * img.naturalWidth));
  const sh = Math.max(1, Math.round(b.h * img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  canvas.getContext("2d")!.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas.toDataURL("image/jpeg", 0.88);
}

// Asks the AI whether each new extra photo shows the same item (see /api/check-photos).
// Returns the photos that passed and a Thai message naming the ones that didn't, or throws on errors.
export async function checkExtraPhotos(title: string, main: string | null | undefined, photos: string[]): Promise<{ passed: string[]; message: string | null }> {
  const res = await fetch("/api/check-photos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, main: main ?? undefined, photos }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "ตรวจรูปไม่สำเร็จ ลองใหม่อีกครั้ง");
  const results: { ok: boolean; reason: string }[] = data.results;
  const bad = results.map((r, i) => (r.ok ? null : `รูปที่เลือกลำดับ ${i + 1}: ${r.reason}`)).filter(Boolean);
  return { passed: photos.filter((_, i) => results[i]?.ok), message: bad.length ? `ไม่ได้เพิ่มรูปที่ไม่ตรงกับสินค้า: ${bad.join(" · ")}` : null };
}
