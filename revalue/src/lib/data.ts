"use client";

import type { User } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { PHOTO_BUCKET } from "./config";
import { SAMPLE_LISTINGS, type Category, type Listing } from "./listings";
import { MAX_PHOTOS, extraPhotoName } from "./photos";
import { getSupabase } from "./supabase/client";

// Name the seller link: favorites also connects listings to profiles, which makes plain "profiles(...)" ambiguous.
const LISTING_COLUMNS =
  "id, seller_id, title, description, category, condition, price, market_low, market_high, weight_kg, photo_path, status, profiles!listings_seller_id_fkey(display_name, verified, sales_count)";

type ListingRow = {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  category: Category;
  condition: string;
  price: number;
  market_low: number;
  market_high: number;
  weight_kg: number | null;
  photo_path: string | null;
  status: Listing["status"];
  profiles: { display_name: string; verified: boolean; sales_count: number } | null;
};

function toListing(row: ListingRow): Listing {
  const supabase = getSupabase();
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    condition: row.condition,
    price: row.price,
    marketLow: row.market_low,
    marketHigh: row.market_high,
    weightKg: row.weight_kg ?? undefined,
    status: row.status,
    sellerId: row.seller_id,
    photoUrl:
      row.photo_path && supabase ? supabase.storage.from(PHOTO_BUCKET).getPublicUrl(row.photo_path).data.publicUrl : undefined,
    seller: {
      name: row.profiles?.display_name ?? "ผู้ขาย",
      verified: row.profiles?.verified ?? false,
      sales: row.profiles?.sales_count ?? 0,
    },
  };
}

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      queueMicrotask(() => setReady(true));
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return { user, ready };
}

// Whether the signed-in user is staff, and head admin. Asked once per user per page load.
type Staff = { admin: boolean; head: boolean };
const NOT_STAFF: Staff = { admin: false, head: false };
const adminCache = new Map<string, Promise<Staff>>();
export function useStaff(): Staff & { ready: boolean } {
  const { user } = useUser();
  const [staff, setStaff] = useState<{ id: string; s: Staff } | null>(null);
  useEffect(() => {
    if (!user) return;
    if (!adminCache.has(user.id)) {
      adminCache.set(
        user.id,
        fetch("/api/admin/me")
          .then((r) => r.json())
          .then((d) => ({ admin: Boolean(d.admin), head: Boolean(d.head) }))
          .catch(() => NOT_STAFF),
      );
    }
    let live = true;
    adminCache.get(user.id)!.then((s) => live && setStaff({ id: user.id, s }));
    return () => {
      live = false;
    };
  }, [user]);
  const mine = user && staff?.id === user.id ? staff.s : NOT_STAFF;
  return { ...mine, ready: !user || staff?.id === user.id };
}

// Whether the signed-in user is staff (shows the admin link).
export const useIsAdmin = () => useStaff().admin;

// Live listings from the database, or the built-in samples in demo mode.
export function useListings() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      queueMicrotask(() => setListings(SAMPLE_LISTINGS));
      return;
    }
    supabase
      .from("listings")
      .select(LISTING_COLUMNS)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (error) setError("โหลดประกาศไม่สำเร็จ");
        setListings(((data ?? []) as unknown as ListingRow[]).map(toListing));
      });
  }, []);
  return { listings, error, demo: !getSupabase() };
}

export function useListing(id: string) {
  const [listing, setListing] = useState<Listing | null | undefined>(undefined);
  const reload = useCallback(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setListing(SAMPLE_LISTINGS.find((l) => l.id === id) ?? null);
      return;
    }
    supabase
      .from("listings")
      .select(LISTING_COLUMNS)
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => setListing(data ? toListing(data as unknown as ListingRow) : null));
  }, [id]);
  useEffect(() => {
    queueMicrotask(reload);
  }, [reload]);
  return { listing, reload };
}

// Listings for a set of ids (e.g. the user's saved items). Removed ones are skipped.
// Null while the current set of ids is still loading (not the previous set's result).
export function useListingsByIds(ids: string[]) {
  const [result, setResult] = useState<{ key: string; listings: Listing[] } | null>(null);
  const key = [...new Set(ids)].sort().join(",");
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    if (!key) {
      queueMicrotask(() => setResult({ key, listings: [] }));
      return;
    }
    let live = true;
    supabase
      .from("listings")
      .select(LISTING_COLUMNS)
      .in("id", key.split(","))
      .neq("status", "removed")
      .then(({ data }) => live && setResult({ key, listings: ((data ?? []) as unknown as ListingRow[]).map(toListing) }));
    return () => {
      live = false;
    };
  }, [key]);
  return result && result.key === key ? result.listings : null;
}

// The signed-in seller's own listings, including reserved and sold ones.
export function useMyListings(userId: string | undefined) {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const reload = useCallback(() => {
    const supabase = getSupabase();
    if (!supabase || !userId) return;
    supabase
      .from("listings")
      .select(LISTING_COLUMNS)
      .eq("seller_id", userId)
      .neq("status", "removed")
      .order("created_at", { ascending: false })
      .then(({ data }) => setListings(((data ?? []) as unknown as ListingRow[]).map(toListing)));
  }, [userId]);
  useEffect(() => {
    queueMicrotask(reload);
  }, [reload]);
  return { listings, reload };
}

// A seller's public shop: everything they listed that isn't removed (on sale, reserved and sold).
// Demo mode: the sample listings form one sample shop.
export function useSellerListings(sellerId: string, sampleShopId: string) {
  const [listings, setListings] = useState<Listing[] | null>(null);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      queueMicrotask(() => setListings(sellerId === sampleShopId ? SAMPLE_LISTINGS : []));
      return;
    }
    supabase
      .from("listings")
      .select(LISTING_COLUMNS)
      .eq("seller_id", sellerId)
      .neq("status", "removed")
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => setListings(((data ?? []) as unknown as ListingRow[]).map(toListing)));
  }, [sellerId, sampleShopId]);
  return listings;
}

export type PublicProfile = { displayName: string; university: string | null; verified: boolean; salesCount: number; joined: string | null };

export function useProfile(id: string, sample?: PublicProfile) {
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      queueMicrotask(() => setProfile(sample ?? null));
      return;
    }
    supabase
      .from("profiles")
      .select("display_name, university, verified, sales_count, created_at")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) =>
        setProfile(
          data
            ? {
                displayName: data.display_name as string,
                university: (data.university as string | null) ?? null,
                verified: Boolean(data.verified),
                salesCount: (data.sales_count as number) ?? 0,
                joined: (data.created_at as string) ?? null,
              }
            : (sample ?? null),
        ),
      );
    // `sample` is a constant object from the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return profile;
}

// Sellers may change price or remove a listing only while it's active (enforced by RLS too).
export async function updateMyListing(id: string, fields: { price?: number; status?: "removed" }) {
  const supabase = getSupabase();
  if (!supabase) throw new Error("ยังไม่ได้เชื่อมต่อฐานข้อมูล");
  const { data, error } = await supabase.from("listings").update(fields).eq("id", id).eq("status", "active").select("id");
  if (error || !data?.length) throw new Error("แก้ไขไม่ได้ ประกาศนี้อาจมีคนซื้อแล้ว");
}

export type NewListing = {
  title: string;
  description: string;
  category: Category;
  condition: string;
  price: number;
  marketLow: number;
  marketHigh: number;
  sig: string; // from the AI scan; /api/listings refuses a market range without it
  photo: Blob | null;
  extraPhotos?: Blob[]; // more angles; stored next to the main photo (see lib/photos.ts)
};

export async function createListing(input: NewListing, userId: string): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("ยังไม่ได้เชื่อมต่อฐานข้อมูล");

  let photoPath: string | null = null;
  if (input.photo) {
    photoPath = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(photoPath, input.photo, { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error("อัปโหลดรูปไม่สำเร็จ");
    // One by one, so a failure never leaves a gap (the product page stops at the first missing number).
    const extras = (input.extraPhotos ?? []).slice(0, MAX_PHOTOS - 1);
    for (let i = 0; i < extras.length; i++) {
      const path = extraPhotoName(photoPath, i + 2);
      if (!path) break;
      const { error: extraError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, extras[i], { contentType: "image/jpeg", upsert: false });
      if (extraError) throw new Error(`อัปโหลดรูปที่ ${i + 2} ไม่สำเร็จ ลองใหม่อีกครั้ง`);
    }
  }

  const res = await fetch("/api/listings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: input.title,
      description: input.description,
      category: input.category,
      condition: input.condition,
      price: input.price,
      marketLow: input.marketLow,
      marketHigh: input.marketHigh,
      sig: input.sig,
      photoPath,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "บันทึกประกาศไม่สำเร็จ");
  return data.id as string;
}

export type ListingEdit = {
  title: string;
  description: string;
  category: Category;
  condition: string;
  price: number;
  // New photo set in order (first = main), as public URLs or data URLs. Leave out to keep the photos.
  photos?: string[];
};

// Storage path from a listing photo's public URL (…/listing-photos/<path>).
function pathFromUrl(url: string | undefined): string | null {
  const m = url?.match(new RegExp(`/${PHOTO_BUCKET}/([^?]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

// The seller edits everything on their own listing while it's for sale (RLS allows this only then).
// New photos are uploaded as a fresh set next to each other (see lib/photos.ts); the old files are then removed.
export async function editMyListing(listing: Listing, userId: string, edit: ListingEdit) {
  const supabase = getSupabase();
  if (!supabase) throw new Error("ยังไม่ได้เชื่อมต่อฐานข้อมูล");

  const fields: Record<string, unknown> = {
    title: edit.title,
    description: edit.description,
    category: edit.category,
    condition: edit.condition,
    price: edit.price,
  };

  let oldMain: string | null = null;
  if (edit.photos) {
    const photos = edit.photos.slice(0, MAX_PHOTOS);
    let newMain: string | null = null;
    if (photos.length) {
      const blobs = await Promise.all(
        photos.map(async (src) => {
          const res = await fetch(src);
          if (!res.ok) throw new Error("โหลดรูปเดิมไม่สำเร็จ ลองใหม่อีกครั้ง");
          return res.blob();
        }),
      );
      newMain = `${userId}/${crypto.randomUUID()}.jpg`;
      for (let i = 0; i < blobs.length; i++) {
        const path = i === 0 ? newMain : extraPhotoName(newMain, i + 1);
        if (!path) break;
        const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blobs[i], { contentType: "image/jpeg", upsert: false });
        if (error) throw new Error(`อัปโหลดรูปที่ ${i + 1} ไม่สำเร็จ ลองใหม่อีกครั้ง`);
      }
    }
    fields.photo_path = newMain;
    oldMain = pathFromUrl(listing.photoUrl);
  }

  const { data, error } = await supabase.from("listings").update(fields).eq("id", listing.id).eq("status", "active").select("id");
  if (error || !data?.length) throw new Error("แก้ไขไม่ได้ ประกาศนี้อาจมีคนซื้อแล้ว");

  // Best effort: an old file left behind only costs storage.
  if (oldMain) {
    const old = [oldMain, ...Array.from({ length: MAX_PHOTOS - 1 }, (_, i) => extraPhotoName(oldMain!, i + 2))].filter(Boolean) as string[];
    await supabase.storage.from(PHOTO_BUCKET).remove(old).catch(() => {});
  }
}
