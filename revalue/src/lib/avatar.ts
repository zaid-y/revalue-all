"use client";

import { useSyncExternalStore } from "react";
import { PHOTO_BUCKET } from "./config";
import { getSupabase } from "./supabase/client";

// Profile pictures live at one fixed path per person in the public photo bucket
// (<user id>/avatar.jpg), so anyone can show a person's picture from their id alone; no database
// column is needed. A person without a picture gets a 404 there, and <Avatar> falls back to a letter.
// Demo mode (no database) keeps the picture in this browser.

const path = (userId: string) => `${userId}/avatar.jpg`;
const demoKey = (userId: string) => `revalue.avatar.${userId}`;

// Bumped after an upload so this browser shows the new picture straight away (not the cached one).
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function avatarUrl(userId: string | undefined): string | null {
  if (!userId) return null;
  const sb = getSupabase();
  if (!sb) {
    try {
      return localStorage.getItem(demoKey(userId));
    } catch {
      return null;
    }
  }
  const url = sb.storage.from(PHOTO_BUCKET).getPublicUrl(path(userId)).data.publicUrl;
  return version ? `${url}?v=${version}` : url;
}

export function useAvatarUrl(userId: string | undefined): string | null {
  // -1 on the server and while hydrating, so the first render matches the server's (the letter);
  // the picture appears right after, and again whenever `version` changes.
  const v = useSyncExternalStore(subscribe, () => version, () => -1);
  return v < 0 ? null : avatarUrl(userId);
}

// Upload (or replace) the signed-in person's picture. Takes a resized JPEG data URL.
export async function saveAvatar(userId: string, dataUrl: string) {
  const sb = getSupabase();
  if (!sb) {
    try {
      localStorage.setItem(demoKey(userId), dataUrl);
    } catch {
      throw new Error("รูปใหญ่เกินที่เบราว์เซอร์นี้เก็บได้ ลองรูปอื่น");
    }
    return emit();
  }
  const blob = await (await fetch(dataUrl)).blob();
  // The bucket lets people add and delete files in their own folder (not overwrite), so remove the old one first.
  await sb.storage.from(PHOTO_BUCKET).remove([path(userId)]);
  const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path(userId), blob, { contentType: "image/jpeg", cacheControl: "60" });
  if (error) throw new Error("อัปโหลดรูปโปรไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง");
  emit();
}

export async function removeAvatar(userId: string) {
  const sb = getSupabase();
  if (!sb) {
    try {
      localStorage.removeItem(demoKey(userId));
    } catch {}
    return emit();
  }
  const { error } = await sb.storage.from(PHOTO_BUCKET).remove([path(userId)]);
  if (error) throw new Error("ลบรูปโปรไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง");
  emit();
}
