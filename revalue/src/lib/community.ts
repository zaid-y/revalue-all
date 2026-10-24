"use client";

// Chat, support tickets, reviews and seller identity checks.
//
// With Supabase connected, chat, reviews and identity checks live in the database
// (supabase/migrations/2026-10-24-chat-reviews-kyc.sql) and chat updates arrive live.
// Support tickets, and everything when no database is connected, stay in this browser
// (localStorage) as demo data. Shipping and receiving call the real /api/orders endpoint.

import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { PHOTO_BUCKET } from "./config";
import { useUser } from "./data";
import type { Listing } from "./listings";
import { needsAction, ratingSummary, type SellerOrder } from "./sellerRules";
import { getSupabase } from "./supabase/client";

// ─── Types ──────────────────────────────────────────────────────────────────

export type Actor = { id: string; name: string; demo: boolean };

export type Message = {
  id: string;
  from: string; // user id, or "system"
  kind: "text" | "image" | "shipped" | "received" | "support";
  text?: string;
  image?: string;
  tracking?: string;
  at: string;
};

export type Thread = {
  id: string;
  listingId: string;
  listingTitle: string;
  listingPrice: number;
  photoUrl?: string;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  createdAt: string;
  messages: Message[];
  readAt: Record<string, string>; // user id → last time they opened it
  sample?: boolean;
};

export type Ticket = {
  id: string;
  ref: string;
  threadId?: string;
  orderId?: string;
  listingTitle: string;
  fromId: string;
  fromName: string;
  role: "buyer" | "seller";
  topic: string;
  detail: string;
  status: "open" | "resolved";
  reply?: string;
  createdAt: string;
  decidedAt?: string;
  sample?: boolean;
};

export type Review = {
  id: string;
  sellerId: string;
  orderId: string;
  buyerId: string;
  buyerName: string;
  listingTitle: string;
  rating: number;
  text: string;
  createdAt: string;
  sample?: boolean;
};

export type Kyc = {
  userId: string;
  displayName: string;
  fullName: string;
  idMasked: string;
  idPhoto: string;
  selfie: string;
  status: "pending" | "approved" | "rejected";
  reason?: string;
  createdAt: string;
  decidedAt?: string;
  sample?: boolean;
} & Partial<KycExtra>;

// The fuller identity check (IDENTITY.md). Saved when the database has the columns; older rows lack them.
export type KycExtra = {
  kind: "person" | "company";
  birthDate: string;
  laserId: string;
  idBackPhoto: string;
  facePhoto: string;
  shopName: string;
  phone: string;
  address: string;
  companyName: string;
  companyId: string;
  companyCert: string;
  signerIdCopy: string;
};

type Store = { threads: Thread[]; tickets: Ticket[]; reviews: Review[]; kyc: Kyc[]; demoOrders: SellerOrder[] };

// ─── Demo identities and sample data ────────────────────────────────────────

export const DEMO_ME = "demo-me";
export const SAMPLE_SELLER = "sample-seller";
const DEMO_NAME = "คุณ (โหมดตัวอย่าง)";
const SAMPLE_SELLER_NAME = "[ร้านตัวอย่าง]";

// Sample listings have no seller id; they all belong to one sample shop.
export const sellerIdOf = (l: Listing) => l.sellerId ?? SAMPLE_SELLER;

const ago = (hours: number) => new Date(Date.UTC(2026, 9, 23, 12) - hours * 3_600_000).toISOString();
const SLIP = (label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#e0d6c4"/><rect x="60" y="50" width="200" height="140" rx="8" fill="#c9b99c"/><text x="160" y="128" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#3b342b">${label}</text></svg>`,
  )}`;

function seed(): Store {
  return {
    threads: [
      {
        id: "t-sample-chair",
        listingId: "gaming-chair",
        listingTitle: "เก้าอี้เกมมิ่ง สภาพดี ใช้ 1 ปี",
        listingPrice: 2500,
        sellerId: SAMPLE_SELLER,
        sellerName: SAMPLE_SELLER_NAME,
        buyerId: DEMO_ME,
        buyerName: DEMO_NAME,
        createdAt: ago(30),
        readAt: { [DEMO_ME]: ago(2) },
        sample: true,
        messages: [
          { id: "m1", from: DEMO_ME, kind: "text", text: "สวัสดีครับ เก้าอี้ยังอยู่ไหมครับ", at: ago(30) },
          { id: "m2", from: SAMPLE_SELLER, kind: "text", text: "ยังอยู่ครับ ซื้อในระบบได้เลย ส่งให้พรุ่งนี้", at: ago(29) },
          { id: "m3", from: SAMPLE_SELLER, kind: "shipped", tracking: "TH0123456789", image: SLIP("รูปพัสดุ (ตัวอย่าง)"), at: ago(3) },
        ],
      },
      {
        id: "t-sample-sell",
        listingId: "demo-my-book",
        listingTitle: "หนังสือเตรียมสอบ TOEIC",
        listingPrice: 250,
        sellerId: DEMO_ME,
        sellerName: DEMO_NAME,
        buyerId: "sample-buyer",
        buyerName: "[ผู้ซื้อตัวอย่าง]",
        createdAt: ago(5),
        readAt: {},
        sample: true,
        messages: [{ id: "m4", from: "sample-buyer", kind: "text", text: "มีรอยขีดเขียนเยอะไหมคะ", at: ago(1) }],
      },
    ],
    tickets: [
      {
        id: "k-sample-1",
        ref: "SP-7Q2M4A",
        listingTitle: "หูฟังไร้สาย (ตัวอย่าง)",
        fromId: "sample-buyer",
        fromName: "[ผู้ซื้อตัวอย่าง]",
        role: "buyer",
        topic: "ยังไม่ได้รับของ",
        detail: "ผู้ขายกดส่งแล้ว 5 วัน เลขพัสดุยังไม่ขยับ",
        status: "open",
        createdAt: ago(6),
        sample: true,
      },
    ],
    reviews: [
      { id: "r1", sellerId: SAMPLE_SELLER, orderId: "x1", buyerId: "x", buyerName: "[ผู้ซื้อตัวอย่าง 1]", listingTitle: "ไมโครเวฟ 20 ลิตร", rating: 5, text: "ของตรงปก แพ็กดีมาก ส่งไว", createdAt: ago(80), sample: true },
      { id: "r2", sellerId: SAMPLE_SELLER, orderId: "x2", buyerId: "x", buyerName: "[ผู้ซื้อตัวอย่าง 2]", listingTitle: "รองเท้าผ้าใบสีขาว", rating: 4, text: "สภาพดีตามรูป มีรอยนิดหน่อยที่บอกไว้", createdAt: ago(200), sample: true },
      { id: "r3", sellerId: SAMPLE_SELLER, orderId: "x3", buyerId: "x", buyerName: "[ผู้ซื้อตัวอย่าง 3]", listingTitle: "หนังสือแคลคูลัส 1", rating: 5, text: "ตอบแชตเร็ว นัดรับง่าย", createdAt: ago(400), sample: true },
    ],
    kyc: [
      {
        userId: "sample-applicant",
        displayName: "[ผู้สมัครตัวอย่าง]",
        fullName: "[ชื่อ นามสกุล]",
        idMasked: "x-xxxx-xxxxx-83-8",
        idPhoto: SLIP("หน้าบัตร (ตัวอย่าง)"),
        selfie: SLIP("เซลฟี่คู่บัตร (ตัวอย่าง)"),
        status: "pending",
        createdAt: ago(4),
        sample: true,
      },
    ],
    // Used only when no database is connected, so the shop and chat can be tried out.
    demoOrders: [
      { id: "o-demo-1", listing_id: "demo-l1", seller_id: DEMO_ME, buyer_id: "x", title: "ไมโครเวฟ 20 ลิตร", amount: 1500, status: "released", created_at: ago(300), released_at: ago(250), payout_to: "seller", payout_status: "paid", payout_amount: 1500 },
      { id: "o-demo-2", listing_id: "demo-l2", seller_id: DEMO_ME, buyer_id: "x", title: "พัดลมตั้งโต๊ะ", amount: 450, status: "released", created_at: ago(120), released_at: ago(20), payout_to: "seller", payout_status: "queued", payout_amount: 450 },
      { id: "o-demo-3", listing_id: "demo-l3", seller_id: DEMO_ME, buyer_id: "x", title: "โคมไฟอ่านหนังสือ", amount: 320, status: "shipped", created_at: ago(40), shipped_at: ago(10), tracking_number: "TH9988776655" },
      { id: "o-demo-4", listing_id: "demo-my-book", seller_id: DEMO_ME, buyer_id: "sample-buyer", title: "หนังสือเตรียมสอบ TOEIC", amount: 250, status: "held", created_at: ago(5) },
      { id: "o-demo-5", listing_id: "gaming-chair", seller_id: SAMPLE_SELLER, buyer_id: DEMO_ME, title: "เก้าอี้เกมมิ่ง สภาพดี ใช้ 1 ปี", amount: 2500, status: "shipped", created_at: ago(26), shipped_at: ago(3), tracking_number: "TH0123456789" },
    ],
  };
}

// ─── The store (localStorage, shared across tabs) ───────────────────────────

const KEY = "revalue-community-v1";
const EMPTY: Store = { threads: [], tickets: [], reviews: [], kyc: [], demoOrders: [] };
let cache: Store | null = null;
const listeners = new Set<() => void>();

function read(): Store {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...EMPTY, ...(JSON.parse(raw) as Store) } : seed();
  } catch {
    cache = seed();
  }
  return cache;
}

function write(next: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    throw new Error("พื้นที่เก็บข้อมูลในเบราว์เซอร์เต็ม ลองใช้รูปที่เล็กลง หรือล้างข้อมูลจำลอง");
  }
  cache = next;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

const noop = () => () => {};

export function useCommunity(): Store & { ready: boolean } {
  const store = useSyncExternalStore(subscribe, read, () => EMPTY);
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const db = useSyncExternalStore(subscribeLive, () => live, () => LIVE_EMPTY);
  if (!getSupabase()) return { ...store, ready };
  return { ...store, threads: db.threads, reviews: db.reviews, kyc: db.kyc, demoOrders: [], ready: db.ready };
}

// ─── The database (when Supabase is connected) ──────────────────────────────

type Live = { threads: Thread[]; reviews: Review[]; kyc: Kyc[]; ready: boolean };
const LIVE_EMPTY: Live = { threads: [], reviews: [], kyc: [], ready: false };
let live: Live = LIVE_EMPTY;
let started = false;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
const liveListeners = new Set<() => void>();
const setLive = (next: Live) => {
  live = next;
  liveListeners.forEach((l) => l());
};

function subscribeLive(cb: () => void) {
  liveListeners.add(cb);
  const sb = getSupabase();
  if (sb && !started) {
    started = true;
    refresh();
    sb.auth.onAuthStateChange(() => refresh());
    // New messages and chats, for both people in a chat (row security still applies).
    sb.channel("community")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, () => refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_threads" }, () => refresh())
      .subscribe();
  }
  return () => {
    liveListeners.delete(cb);
  };
}

// Reloads everything, batching bursts of changes into one round of queries.
// shortcut: refetches the newest 100 chats and 500 reviews on every change; page them when traffic grows.
// Resolves once the reload has landed, for callers that need the new data before moving on.
let waiting: (() => void)[] = [];
function refresh(): Promise<void> {
  clearTimeout(refreshTimer);
  const done = new Promise<void>((resolve) => waiting.push(resolve));
  refreshTimer = setTimeout(async () => {
    const resolveAll = waiting;
    waiting = [];
    const sb = getSupabase();
    try {
      if (!sb) return;
      const {
        data: { session },
      } = await sb.auth.getSession();
      const me = session?.user.id;
      const [threads, reviews, kyc] = await Promise.all([me ? loadThreads(sb, me) : [], loadReviews(sb), me ? loadOwnKyc(sb, me) : []]);
      setLive({ threads, reviews, kyc, ready: true });
    } catch {
      setLive({ ...live, ready: true }); // a failed reload keeps what is on screen instead of loading forever
    } finally {
      resolveAll.forEach((r) => r());
    }
  }, 150);
  return done;
}

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- the client has no generated types

async function loadThreads(sb: SupabaseClient, me: string): Promise<Thread[]> {
  const { data: rows } = await sb
    .from("chat_threads")
    .select(
      "id, listing_id, buyer_id, seller_id, created_at, listing:listings(title, price, photo_path), buyer:profiles!chat_threads_buyer_id_fkey(display_name), seller:profiles!chat_threads_seller_id_fkey(display_name)",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  const ts = (rows ?? []) as Row[];
  if (!ts.length) return [];
  const ids = ts.map((t) => t.id);
  const [{ data: msgs }, { data: reads }] = await Promise.all([
    // Newest first, so a busy inbox drops its oldest messages, not its newest; put back in order below.
    sb.from("chat_messages").select("*").in("thread_id", ids).order("created_at", { ascending: false }).limit(3000),
    sb.from("chat_reads").select("thread_id, read_at").eq("user_id", me),
  ]);
  // Chat photos are private: show them through short-lived signed links.
  const paths = [...new Set(((msgs ?? []) as Row[]).map((m) => m.image_path).filter(Boolean))] as string[];
  const { data: signed } = paths.length ? await sb.storage.from("chat-images").createSignedUrls(paths, 3600) : { data: [] };
  const urlByPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const readBy = new Map(((reads ?? []) as Row[]).map((r) => [r.thread_id, r.read_at as string]));
  return ts.map((t) => ({
    id: t.id,
    listingId: t.listing_id,
    listingTitle: t.listing?.title ?? "สินค้า",
    listingPrice: t.listing?.price ?? 0,
    photoUrl: t.listing?.photo_path ? sb.storage.from(PHOTO_BUCKET).getPublicUrl(t.listing.photo_path).data.publicUrl : undefined,
    sellerId: t.seller_id,
    sellerName: t.seller?.display_name ?? "ผู้ขาย",
    buyerId: t.buyer_id,
    buyerName: t.buyer?.display_name ?? "ผู้ซื้อ",
    createdAt: t.created_at,
    readAt: (() => {
      const db = readBy.get(t.id), mine = myReads.get(me, t.id);
      const best = ms(mine) > ms(db) ? mine : db;
      return best ? { [me]: best } : {};
    })(),
    messages: ((msgs ?? []) as Row[])
      .filter((m) => m.thread_id === t.id)
      .reverse()
      .map((m) => ({
        id: m.id,
        from: m.sender_id,
        kind: m.kind,
        text: m.body ?? undefined,
        image: m.image_path ? (urlByPath.get(m.image_path) ?? undefined) : undefined,
        tracking: m.tracking ?? undefined,
        at: m.created_at,
      })),
  }));
}

async function loadReviews(sb: SupabaseClient): Promise<Review[]> {
  const { data } = await sb
    .from("reviews")
    .select("id, order_id, seller_id, buyer_id, listing_title, rating, body, created_at, buyer:profiles!reviews_buyer_id_fkey(display_name)")
    .order("created_at", { ascending: false })
    .limit(500);
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    sellerId: r.seller_id,
    orderId: r.order_id,
    buyerId: r.buyer_id,
    buyerName: r.buyer?.display_name ?? "ผู้ซื้อ",
    listingTitle: r.listing_title,
    rating: r.rating,
    text: r.body,
    createdAt: r.created_at,
  }));
}

// The person's own request; staff see everyone's through useKycQueue.
async function loadOwnKyc(sb: SupabaseClient, me: string): Promise<Kyc[]> {
  const { data: r } = await sb.from("kyc_requests").select("*").eq("user_id", me).maybeSingle();
  return r ? [kycFromRow(r as Row, "")] : [];
}

const kycFromRow = (r: Row, displayName: string): Kyc => ({
  userId: r.user_id,
  displayName,
  fullName: r.full_name,
  idMasked: r.id_masked,
  idPhoto: "",
  selfie: "",
  status: r.status,
  reason: r.reason ?? undefined,
  createdAt: r.created_at,
  decidedAt: r.decided_at ?? undefined,
  kind: r.seller_kind ?? undefined,
  birthDate: r.birth_date ?? undefined,
  laserId: r.laser_id ?? undefined,
  shopName: r.shop_name ?? undefined,
  phone: r.phone ?? undefined,
  address: r.address ?? undefined,
  companyName: r.company_name ?? undefined,
  companyId: r.company_id ?? undefined,
});

// A data: URL (from toResizedDataUrl) uploaded to a private bucket; returns its path.
async function upload(sb: SupabaseClient, bucket: string, folder: string, dataUrl: string) {
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: blob.type || "image/jpeg" });
  if (error) throw new Error("อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง");
  return path;
}

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const ref = (prefix: string) => `${prefix}-${uid().replace(/-/g, "").slice(0, 6).toUpperCase()}`;

export function resetCommunityDemo() {
  write(seed());
}

// ─── Who is acting ──────────────────────────────────────────────────────────

// The signed-in user, or a demo identity when no database is connected.
export function useActor(): { actor: Actor | null; ready: boolean } {
  const { user, ready } = useUser();
  const [name, setName] = useState<string | null>(null);
  const supabase = getSupabase();
  useEffect(() => {
    if (!supabase || !user) return;
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => setName((data?.display_name as string) ?? null));
  }, [supabase, user]);
  const id = supabase ? user?.id : DEMO_ME;
  const shown = supabase ? (name ?? user?.email?.split("@")[0] ?? "ผู้ใช้") : DEMO_NAME;
  // Same object until the person changes, so hooks that depend on it don't refetch every render.
  const actor = useMemo<Actor | null>(() => (id ? { id, name: shown, demo: !supabase } : null), [id, shown, supabase]);
  return { actor, ready: supabase ? ready : true };
}

// ─── Orders (real when connected, demo otherwise) ───────────────────────────

export function useOrders(actor: Actor | null) {
  const { demoOrders, ready } = useCommunity();
  const [real, setReal] = useState<SellerOrder[] | null>(null);
  const reload = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !actor || actor.demo) return;
    const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200);
    setReal((data as SellerOrder[]) ?? []);
  }, [actor]);
  useEffect(() => {
    queueMicrotask(reload);
  }, [reload]);
  if (!actor) return { orders: null, reload };
  // null until loaded, so pages show a placeholder instead of ฿0 totals.
  return { orders: actor.demo ? (ready ? demoOrders : null) : real, reload };
}

// Move an order forward: the real endpoint when connected, the demo copy otherwise.
export async function orderAction(actor: Actor, order: SellerOrder, body: { action: "ship" | "confirm"; trackingNumber?: string }) {
  if (actor.demo) {
    const s = read();
    const patch: Partial<SellerOrder> =
      body.action === "ship"
        ? { status: "shipped", tracking_number: body.trackingNumber, shipped_at: now() }
        : { status: "released", released_at: now(), payout_to: "seller", payout_status: "queued", payout_amount: order.amount };
    write({ ...s, demoOrders: s.demoOrders.map((o) => (o.id === order.id ? { ...o, ...patch } : o)) });
    return;
  }
  const res = await fetch(`/api/orders/${order.id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "ทำรายการไม่สำเร็จ");
}

// The order that belongs to a chat: same item, same buyer, newest first, unfinished ones ignored.
export function orderForThread(orders: SellerOrder[] | null, t: Thread): SellerOrder | null {
  return (
    orders
      ?.filter((o) => o.listing_id === t.listingId && o.buyer_id === t.buyerId && !["cancelled", "awaiting_payment"].includes(o.status))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null
  );
}

// What needs the person, for the red dots: unread chats and orders waiting on their step.
// shortcut: each component using this loads the orders itself (a few small queries per page); share one load if pages get slow.
export function useNotifications() {
  const { actor } = useActor();
  const { threads } = useCommunity();
  const { orders } = useOrders(actor);
  const seen = useSyncExternalStore(subscribeSeen, () => (actor ? (seenAt(actor.id) ?? "") : ""), () => "");
  if (!actor) return { chat: false, orders: false };
  const seenMs = ms(seen);
  return {
    chat: threads.some(
      (t) =>
        (t.buyerId === actor.id || t.sellerId === actor.id) &&
        unread(t, actor.id) &&
        t.messages.some((m) => m.from !== actor.id && ms(m.at) > seenMs),
    ),
    orders: (orders ?? []).some((o) => needsAction(o, actor.id)),
  };
}

// ─── Chat ───────────────────────────────────────────────────────────────────

export const threadsFor = (threads: Thread[], userId: string) =>
  threads
    .filter((t) => t.buyerId === userId || t.sellerId === userId)
    .sort((a, b) => (b.messages.at(-1)?.at ?? b.createdAt).localeCompare(a.messages.at(-1)?.at ?? a.createdAt));

// Compare real times: message times come from the server, read times may come from this device,
// and the two are written in different formats.
const ms = (iso: string | undefined) => (iso ? Date.parse(iso) || 0 : 0);
export const unread = (t: Thread, userId: string) => {
  const readAt = ms(t.readAt[userId]);
  return t.messages.some((m) => m.from !== userId && ms(m.at) > readAt);
};

// "Read up to here": never earlier than the newest message, so a device clock that runs slow
// can't leave the newest message looking unread.
function readStamp(t: Thread | undefined): string {
  const newest = Math.max(0, ...(t?.messages ?? []).map((m) => ms(m.at)));
  return new Date(Math.max(Date.now(), newest)).toISOString();
}

// Read markers this browser has set, per user and chat. Kept in localStorage as well as the
// database, so neither a reload racing the save nor a failed save brings the dot back.
const READS_KEY = "revalue.chatReads";
function loadJson(key: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}
function saveJson(key: string, value: Record<string, string>) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
const myReads = {
  get: (userId: string, threadId: string) => loadJson(READS_KEY)[`${userId}:${threadId}`],
  set: (userId: string, threadId: string, at: string) => saveJson(READS_KEY, { ...loadJson(READS_KEY), [`${userId}:${threadId}`]: at }),
};

// When the person last looked at the chat page. The red dot on the chat icon is for messages
// that arrived after that; each chat in the list stays bold until it is opened.
const SEEN_KEY = "revalue.chatSeen";
const seenListeners = new Set<() => void>();
const seenAt = (userId: string) => loadJson(SEEN_KEY)[userId];
function subscribeSeen(cb: () => void) {
  seenListeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === SEEN_KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    seenListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}
export function markInboxSeen(userId: string, threads: Thread[]) {
  const mine = threads.filter((t) => t.buyerId === userId || t.sellerId === userId);
  const newest = Math.max(0, ...mine.flatMap((t) => t.messages.map((m) => ms(m.at))));
  const at = new Date(Math.max(Date.now(), newest)).toISOString();
  if (ms(seenAt(userId)) >= ms(at) - 1000) return;
  saveJson(SEEN_KEY, { ...loadJson(SEEN_KEY), [userId]: at });
  seenListeners.forEach((l) => l());
}

// The chat for (listing, buyer), creating it on first contact.
async function dbThread(sb: SupabaseClient, row: { listing_id: string; buyer_id: string; seller_id: string }) {
  const find = () => sb.from("chat_threads").select("id").eq("listing_id", row.listing_id).eq("buyer_id", row.buyer_id).maybeSingle();
  const found = (await find()).data;
  if (found) return found.id as string;
  const { data, error } = await sb.from("chat_threads").insert(row).select("id").single();
  if (data) {
    await refresh(); // so the chat page finds the new chat instead of showing "not found"
    return data.id as string;
  }
  const again = (await find()).data; // the other side opened it at the same moment
  if (again) return again.id as string;
  throw new Error(error?.code === "42501" ? "เปิดแชตกับสินค้านี้ไม่ได้" : "เปิดแชตไม่สำเร็จ ลองใหม่อีกครั้ง");
}

// Open the chat about a listing, creating it on first contact. Returns its id.
export async function openThread(listing: Listing, buyer: Actor): Promise<string> {
  const sb = getSupabase();
  if (sb) {
    if (!listing.sellerId) throw new Error("สินค้าตัวอย่างยังแชตไม่ได้");
    return dbThread(sb, { listing_id: listing.id, buyer_id: buyer.id, seller_id: listing.sellerId });
  }
  const s = read();
  const existing = s.threads.find((t) => t.listingId === listing.id && t.buyerId === buyer.id);
  if (existing) return existing.id;
  const t: Thread = {
    id: uid(),
    listingId: listing.id,
    listingTitle: listing.title,
    listingPrice: listing.price,
    photoUrl: listing.photoUrl,
    sellerId: sellerIdOf(listing),
    sellerName: listing.seller.name,
    buyerId: buyer.id,
    buyerName: buyer.name,
    createdAt: now(),
    messages: [],
    readAt: {},
  };
  write({ ...s, threads: [t, ...s.threads] });
  return t.id;
}

// Open the chat for an order (bought without chatting first). Names fill in from either side later.
export async function openThreadForOrder(o: SellerOrder, me: Actor): Promise<string> {
  const sb = getSupabase();
  if (sb) return dbThread(sb, { listing_id: o.listing_id, buyer_id: o.buyer_id, seller_id: o.seller_id });
  const s = read();
  const existing = s.threads.find((t) => t.listingId === o.listing_id && t.buyerId === o.buyer_id);
  if (existing) return existing.id;
  const selling = me.id === o.seller_id;
  const t: Thread = {
    id: uid(),
    listingId: o.listing_id,
    listingTitle: o.title,
    listingPrice: o.amount,
    sellerId: o.seller_id,
    sellerName: selling ? me.name : "ผู้ขาย",
    buyerId: o.buyer_id,
    buyerName: selling ? "ผู้ซื้อ" : me.name,
    createdAt: now(),
    messages: [],
    readAt: {},
  };
  write({ ...s, threads: [t, ...s.threads] });
  return t.id;
}

async function addMessage(threadId: string, m: Omit<Message, "id" | "at">) {
  const sb = getSupabase();
  if (sb) {
    const image_path = m.image ? await upload(sb, "chat-images", threadId, m.image) : null;
    const { error } = await sb
      .from("chat_messages")
      .insert({ thread_id: threadId, sender_id: m.from, kind: m.kind, body: m.text ?? null, tracking: m.tracking ?? null, image_path });
    if (error) throw new Error("ส่งข้อความไม่สำเร็จ ลองใหม่อีกครั้ง");
    const at = readStamp(live.threads.find((x) => x.id === threadId));
    myReads.set(m.from, threadId, at);
    await sb.from("chat_reads").upsert({ thread_id: threadId, user_id: m.from, read_at: at });
    refresh();
    return;
  }
  const s = read();
  const msg: Message = { ...m, id: uid(), at: now() };
  write({
    ...s,
    threads: s.threads.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, msg], readAt: { ...t.readAt, [m.from]: msg.at } } : t)),
  });
}

export const sendText = (threadId: string, from: string, text: string) => addMessage(threadId, { from, kind: "text", text: text.trim().slice(0, 1000) });
export const sendImage = (threadId: string, from: string, image: string) => addMessage(threadId, { from, kind: "image", image });
export const postShipped = (threadId: string, from: string, tracking: string, image: string) =>
  addMessage(threadId, { from, kind: "shipped", tracking, image });
export const postReceived = (threadId: string, from: string) => addMessage(threadId, { from, kind: "received" });

export function markRead(threadId: string, userId: string) {
  const sb = getSupabase();
  const s = sb ? live : read();
  const t = s.threads.find((x) => x.id === threadId);
  if (!t || !unread(t, userId)) return;
  const at = readStamp(t);
  if (sb) {
    myReads.set(userId, threadId, at);
    setLive({ ...live, threads: live.threads.map((x) => (x.id === threadId ? { ...x, readAt: { [userId]: at } } : x)) });
    void sb
      .from("chat_reads")
      .upsert({ thread_id: threadId, user_id: userId, read_at: at })
      .then(({ error }) => error && console.warn("chat_reads save failed", error.message));
    return;
  }
  const local = read();
  write({ ...local, threads: local.threads.map((x) => (x.id === threadId ? { ...x, readAt: { ...x.readAt, [userId]: at } } : x)) });
}

// ─── Support ────────────────────────────────────────────────────────────────

export function reportSupport(input: Omit<Ticket, "id" | "ref" | "status" | "createdAt">): Ticket {
  const s = read();
  const ticket: Ticket = { ...input, id: uid(), ref: ref("SP"), status: "open", createdAt: now() };
  const msg: Message = { id: uid(), from: input.fromId, kind: "support", text: `${input.topic} · เรื่อง ${ticket.ref}`, at: ticket.createdAt };
  write({
    ...s,
    tickets: [ticket, ...s.tickets],
    threads: input.threadId ? s.threads.map((t) => (t.id === input.threadId ? { ...t, messages: [...t.messages, msg] } : t)) : s.threads,
  });
  return ticket;
}

export function resolveTicket(id: string, reply: string) {
  const s = read();
  const t = s.tickets.find((x) => x.id === id);
  if (!t || t.status !== "open") throw new Error("เรื่องนี้ปิดไปแล้ว");
  write({ ...s, tickets: s.tickets.map((x) => (x.id === id ? { ...x, status: "resolved", reply: reply.trim(), decidedAt: now() } : x)) });
}

// ─── Reviews ────────────────────────────────────────────────────────────────

export async function addReview(r: Omit<Review, "id" | "createdAt">) {
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb
      .from("reviews")
      .insert({ order_id: r.orderId, seller_id: r.sellerId, buyer_id: r.buyerId, rating: Math.min(5, Math.max(1, Math.round(r.rating))), body: r.text.trim().slice(0, 500) });
    if (error) throw new Error(error.code === "23505" ? "รีวิวคำสั่งซื้อนี้ไปแล้ว" : "รีวิวได้หลังยืนยันรับของแล้วเท่านั้น");
    refresh();
    return;
  }
  const s = read();
  if (s.reviews.some((x) => x.orderId === r.orderId)) throw new Error("รีวิวคำสั่งซื้อนี้ไปแล้ว");
  write({ ...s, reviews: [{ ...r, rating: Math.min(5, Math.max(1, Math.round(r.rating))), text: r.text.trim().slice(0, 500), id: uid(), createdAt: now() }, ...s.reviews] });
}

export const ratingFor = (reviews: Review[], sellerId: string) => ratingSummary(reviews.filter((r) => r.sellerId === sellerId).map((r) => r.rating));

// ─── Identity check ─────────────────────────────────────────────────────────

export async function submitKyc(k: Omit<Kyc, "status" | "createdAt">) {
  const sb = getSupabase();
  if (sb) {
    // ID photos go to a private bucket only staff can read; the request row keeps just the paths.
    const optional = (dataUrl: string | undefined) => (dataUrl ? upload(sb, "kyc", k.userId, dataUrl) : Promise.resolve(null));
    const [id_photo_path, selfie_path, id_back_photo_path, face_photo_path, company_cert_path, signer_id_copy_path] = await Promise.all([
      upload(sb, "kyc", k.userId, k.idPhoto),
      upload(sb, "kyc", k.userId, k.selfie),
      optional(k.idBackPhoto),
      optional(k.facePhoto),
      optional(k.companyCert),
      optional(k.signerIdCopy),
    ]);
    const base = {
      user_id: k.userId,
      full_name: k.fullName,
      id_masked: k.idMasked,
      id_photo_path,
      selfie_path,
      status: "pending",
      reason: null,
      decided_at: null,
      decided_by: null,
      created_at: now(),
    };
    const extra = {
      seller_kind: k.kind ?? null,
      birth_date: k.birthDate ?? null,
      laser_id: k.laserId ?? null,
      id_back_photo_path,
      face_photo_path,
      shop_name: k.shopName ?? null,
      phone: k.phone ?? null,
      address: k.address ?? null,
      company_name: k.companyName ?? null,
      company_id: k.companyId ?? null,
      company_cert_path,
      signer_id_copy_path,
    };
    let { error } = await sb.from("kyc_requests").upsert({ ...base, ...extra });
    // PGRST204: the new columns aren't in the database yet (IDENTITY.md). Send what it can take,
    // and remove the extra photos so they aren't left behind without a row pointing at them.
    if (error?.code === "PGRST204") {
      console.warn("kyc_requests is missing the IDENTITY.md columns; sent the basic request only");
      const orphans = [id_back_photo_path, face_photo_path, company_cert_path, signer_id_copy_path].filter(Boolean) as string[];
      if (orphans.length) await sb.storage.from("kyc").remove(orphans).catch(() => {});
      ({ error } = await sb.from("kyc_requests").upsert(base));
    }
    if (error) throw new Error(error.code === "42501" ? "ส่งเอกสารไปแล้ว รอเจ้าหน้าที่ตรวจ" : "ส่งเอกสารไม่สำเร็จ ลองใหม่อีกครั้ง");
    refresh();
    return;
  }
  const s = read();
  write({ ...s, kyc: [{ ...k, status: "pending", createdAt: now() }, ...s.kyc.filter((x) => x.userId !== k.userId)] });
}

export async function decideKyc(userId: string, status: "approved" | "rejected", reason?: string) {
  if (getSupabase()) {
    const res = await fetch(`/api/admin/kyc/${userId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, reason }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "บันทึกไม่สำเร็จ");
    return;
  }
  const s = read();
  const k = s.kyc.find((x) => x.userId === userId);
  if (!k || k.status !== "pending") throw new Error("คำขอนี้ตัดสินไปแล้ว");
  write({ ...s, kyc: s.kyc.map((x) => (x.userId === userId ? { ...x, status, reason, decidedAt: now() } : x)) });
}

// Every identity request, for the staff page: from the server when connected (with photo links).
export function useKycQueue() {
  const demo = useCommunity();
  const [rows, setRows] = useState<Kyc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!getSupabase()) return;
    const res = await fetch("/api/admin/kyc");
    const data = await res.json().catch(() => ({}));
    if (res.ok) setRows(data.kyc);
    else setError(data.error ?? "โหลดคำขอไม่สำเร็จ");
  }, []);
  useEffect(() => {
    queueMicrotask(reload);
  }, [reload]);
  if (!getSupabase()) return { kyc: demo.kyc, ready: demo.ready, error: null, reload };
  return { kyc: rows ?? [], ready: rows !== null || error !== null, error, reload };
}

// Verified = the database says so (set by staff), or the demo approval in this browser.
export function useVerified(userId: string | undefined) {
  const { kyc, ready: storeReady } = useCommunity();
  const [db, setDb] = useState<{ id: string; verified: boolean } | null>(null);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !userId) return;
    supabase
      .from("profiles")
      .select("verified")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => setDb({ id: userId, verified: Boolean(data?.verified) }));
  }, [userId]);
  const request = kyc.find((k) => k.userId === userId) ?? null;
  const dbVerified = db?.id === userId && db?.verified === true;
  // ready: we know the answer (so pages don't flash a "verify first" gate while loading).
  const ready = !userId ? true : getSupabase() ? db?.id === userId : storeReady;
  return { verified: userId === SAMPLE_SELLER || dbVerified || request?.status === "approved", request, ready };
}
