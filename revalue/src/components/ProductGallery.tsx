"use client";

import { useEffect, useState } from "react";
import { extraPhotoName, MAX_PHOTOS } from "@/lib/photos";

function canLoad(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

// A listing's extra photos, found by name (lib/photos.ts): try -2, -3, … and stop at the first that doesn't exist.
// done: the search has finished, so `urls` is the whole set.
export function useExtraPhotoSet(photoUrl: string | undefined): { urls: string[]; done: boolean } {
  const [found, setFound] = useState<{ for: string; urls: string[]; done: boolean } | null>(null);
  useEffect(() => {
    if (!photoUrl) return;
    let live = true;
    (async () => {
      const urls: string[] = [];
      for (let n = 2; n <= MAX_PHOTOS; n++) {
        const url = extraPhotoName(photoUrl, n);
        if (!url || !(await canLoad(url)) || !live) break;
        urls.push(url);
        setFound({ for: photoUrl, urls: [...urls], done: false });
      }
      if (live) setFound({ for: photoUrl, urls, done: true });
    })();
    return () => {
      live = false;
    };
  }, [photoUrl]);
  if (!photoUrl) return { urls: [], done: true };
  return found && found.for === photoUrl ? { urls: found.urls, done: found.done } : { urls: [], done: false };
}

export const useExtraPhotos = (photoUrl: string | undefined) => useExtraPhotoSet(photoUrl).urls;

function PhotoPlaceholder({ size }: { size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="1" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M21 16l-5-5-8 8" />
    </svg>
  );
}

function Arrow({ dir, onClick }: { dir: "prev" | "next"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === "prev" ? "รูปก่อนหน้า" : "รูปถัดไป"}
      className={`absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-page/90 text-fg shadow-sm hover:bg-page ${
        dir === "prev" ? "left-2" : "right-2"
      }`}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={dir === "prev" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );
}

// Main photo plus the seller's extra angles. Thumbnails sit on the left on desktop and under the photo on phones.
// Mount with key={listing.id} so it starts fresh for each listing.
export default function ProductGallery({ photoUrl, title }: { photoUrl?: string; title: string }) {
  const extras = useExtraPhotos(photoUrl);
  const [index, setIndex] = useState(0);

  if (!photoUrl) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-surface text-fg-muted/50">
        <PhotoPlaceholder size={72} />
      </div>
    );
  }

  const photos = [photoUrl, ...extras];
  const at = Math.min(index, photos.length - 1);
  const many = photos.length > 1;
  const go = (step: number) => setIndex((at + step + photos.length) % photos.length);

  return (
    <div className="flex flex-col gap-4 lg:flex-row-reverse">
      <div
        className="relative min-w-0 flex-1"
        onKeyDown={(e) => {
          if (!many) return;
          if (e.key === "ArrowLeft") go(-1);
          if (e.key === "ArrowRight") go(1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photos[at]} alt={many ? `${title} (รูปที่ ${at + 1} จาก ${photos.length})` : title} className="aspect-square w-full rounded-lg bg-surface object-cover" />
        {many && (
          <>
            <Arrow dir="prev" onClick={() => go(-1)} />
            <Arrow dir="next" onClick={() => go(1)} />
            <span aria-hidden="true" className="absolute right-4 bottom-4 rounded-full bg-page/90 px-2 py-1 text-xs font-medium text-fg">
              {at + 1}/{photos.length}
            </span>
          </>
        )}
      </div>

      {many && (
        <ul aria-label="รูปทั้งหมด" className="flex flex-none gap-2 overflow-x-auto pb-1 lg:w-20 lg:flex-col lg:overflow-visible lg:pb-0">
          {photos.map((src, i) => (
            <li key={src} className="flex-none">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`ดูรูปที่ ${i + 1}`}
                aria-current={i === at ? "true" : undefined}
                className={`block overflow-hidden rounded-lg border-2 transition-colors ${i === at ? "border-fg" : "border-transparent hover:border-line-strong"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-16 w-16 bg-surface object-cover lg:h-[76px] lg:w-[76px]" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
