"use client";

// Chat, support tickets, reviews and seller identity checks.
//
// The database has no tables for these yet, so they live in this browser (localStorage) as
// demo data. Orders are real when Supabase is connected: shipping and receiving in the chat
// call the same /api/orders endpoint as the orders page. SELLER-SHOP.md lists the tables and
// routes the backend needs; this file is the only place to swap.

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useUser } from "./data";
import type { Listing } from "./listings";
import { ratingSummary, type SellerOrder } from "./sellerRules";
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
  return { ...store, ready };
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

// ─── Chat ───────────────────────────────────────────────────────────────────

export const threadsFor = (threads: Thread[], userId: string) =>
  threads
    .filter((t) => t.buyerId === userId || t.sellerId === userId)
    .sort((a, b) => (b.messages.at(-1)?.at ?? b.createdAt).localeCompare(a.messages.at(-1)?.at ?? a.createdAt));

export const unread = (t: Thread, userId: string) =>
  t.messages.some((m) => m.from !== userId && m.at > (t.readAt[userId] ?? ""));

// Open the chat about a listing, creating it on first contact. Returns its id.
export function openThread(listing: Listing, buyer: Actor): string {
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
export function openThreadForOrder(o: SellerOrder, me: Actor): string {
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

function addMessage(threadId: string, m: Omit<Message, "id" | "at">) {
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
  const s = read();
  const t = s.threads.find((x) => x.id === threadId);
  if (!t || !t.messages.some((m) => m.from !== userId && m.at > (t.readAt[userId] ?? ""))) return;
  write({ ...s, threads: s.threads.map((x) => (x.id === threadId ? { ...x, readAt: { ...x.readAt, [userId]: now() } } : x)) });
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

export function addReview(r: Omit<Review, "id" | "createdAt">) {
  const s = read();
  if (s.reviews.some((x) => x.orderId === r.orderId)) throw new Error("รีวิวคำสั่งซื้อนี้ไปแล้ว");
  write({ ...s, reviews: [{ ...r, rating: Math.min(5, Math.max(1, Math.round(r.rating))), text: r.text.trim().slice(0, 500), id: uid(), createdAt: now() }, ...s.reviews] });
}

export const ratingFor = (reviews: Review[], sellerId: string) => ratingSummary(reviews.filter((r) => r.sellerId === sellerId).map((r) => r.rating));

// ─── Identity check ─────────────────────────────────────────────────────────

export function submitKyc(k: Omit<Kyc, "status" | "createdAt">) {
  const s = read();
  write({ ...s, kyc: [{ ...k, status: "pending", createdAt: now() }, ...s.kyc.filter((x) => x.userId !== k.userId)] });
}

export function decideKyc(userId: string, status: "approved" | "rejected", reason?: string) {
  const s = read();
  const k = s.kyc.find((x) => x.userId === userId);
  if (!k || k.status !== "pending") throw new Error("คำขอนี้ตัดสินไปแล้ว");
  write({ ...s, kyc: s.kyc.map((x) => (x.userId === userId ? { ...x, status, reason, decidedAt: now() } : x)) });
}

// Verified = the database says so (set by staff), or the demo approval in this browser.
export function useVerified(userId: string | undefined) {
  const { kyc } = useCommunity();
  const [db, setDb] = useState(false);
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !userId) return;
    supabase
      .from("profiles")
      .select("verified")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => setDb(Boolean(data?.verified)));
  }, [userId]);
  const request = kyc.find((k) => k.userId === userId) ?? null;
  return { verified: userId === SAMPLE_SELLER || db || request?.status === "approved", request };
}
