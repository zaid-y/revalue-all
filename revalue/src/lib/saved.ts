"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getSupabase } from "./supabase/client";

// One shared copy of the signed-in user's saved listing ids, so every heart on the
// page reads the same data without its own database query.
let saved = new Set<string>();
let loadedFor: string | null = null;
let fetchedFor: string | null = null; // set once the list has actually arrived
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

async function load(userId: string) {
  const supabase = getSupabase();
  if (!supabase || loadedFor === userId) return;
  loadedFor = userId;
  const { data } = await supabase.from("favorites").select("listing_id");
  saved = new Set((data ?? []).map((r) => r.listing_id as string));
  fetchedFor = userId;
  emit();
}

export function useSavedIds(userId: string | undefined): Set<string> {
  useEffect(() => {
    if (userId) load(userId);
    else if (loadedFor) {
      loadedFor = null;
      fetchedFor = null;
      saved = new Set();
      emit();
    }
  }, [userId]);
  return useSyncExternalStore(subscribe, () => saved, () => saved);
}

// Optimistic toggle: flip the heart immediately, undo it if the database refuses.
export async function toggleSaved(listingId: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const wasSaved = saved.has(listingId);
  const next = new Set(saved);
  if (wasSaved) next.delete(listingId);
  else next.add(listingId);
  saved = next;
  emit();
  const { error } = wasSaved
    ? await supabase.from("favorites").delete().eq("listing_id", listingId)
    : await supabase.from("favorites").insert({ listing_id: listingId });
  if (error) {
    const undo = new Set(saved);
    if (wasSaved) undo.add(listingId);
    else undo.delete(listingId);
    saved = undo;
    emit();
    throw new Error("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
  }
}

// True once the signed-in user's saved list has loaded (so pages don't flash "nothing saved" first).
export function useSavedLoaded(userId: string | undefined): boolean {
  return useSyncExternalStore(
    subscribe,
    () => Boolean(userId) && fetchedFor === userId,
    () => false,
  );
}
