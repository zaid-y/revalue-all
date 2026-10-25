"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ratingFor, useActor, useCommunity, useOrders, useVerified } from "@/lib/community";
import { useListingsByIds, useMyListings } from "@/lib/data";
import { toResizedDataUrl } from "@/lib/image";
import { removeAvatar, saveAvatar, useAvatarUrl } from "@/lib/avatar";
import { formatBaht } from "@/lib/listings";
import { useSavedIds } from "@/lib/saved";
import { PAYOUT_LABEL, PENDING, sellerLevel, sellerSummary, type SellerOrder } from "@/lib/sellerRules";
import { Avatar, Stars, VerifiedBadge, day } from "@/components/CommunityParts";
import PayoutInfoForm from "@/components/PayoutInfoForm";

type Tab = "dashboard" | "listings" | "payout" | "purchases" | "saved" | "reviews";
type Sub = "orders" | "sold" | "payouts";

const TABS: { id: Tab; label: string }[] = [
  { id: "listings", label: "รายการของฉัน" },
  { id: "dashboard", label: "แดชบอร์ด" },
  { id: "payout", label: "ตัวเลือกการรับเงิน" },
  { id: "purchases", label: "การซื้อของฉัน" },
  { id: "saved", label: "รายการโปรดของฉัน" },
  { id: "reviews", label: "รีวิวของฉัน" },
];

const ORDER_STATUS: Partial<Record<SellerOrder["status"], { text: string; tone: string }>> = {
  awaiting_payment: { text: "รอชำระเงิน", tone: "neutral" },
  held: { text: "ผู้ซื้อจ่ายแล้ว · รอส่งของ", tone: "high" },
  shipped: { text: "ส่งแล้ว · รอยืนยันรับ", tone: "high" },
  dispute: { text: "มีเคส · ทีมงานกำลังตรวจ", tone: "warn" },
  released: { text: "สำเร็จ", tone: "fair" },
  refunded: { text: "คืนเงินแล้ว", tone: "neutral" },
  cancelled: { text: "ยกเลิก", tone: "neutral" },
};

const baht = (n: number) => `฿${formatBaht(n)}`;

// ─── Small pieces ───────────────────────────────────────────────────────────

const Icon = ({ d }: { d: string }) => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const ICON = {
  hold: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  transfer: "M4 7h13l-3-3M20 17H7l3 3",
  total: "M12 3v18M17 7.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2.2 2.6 5 3.2 5 1.4 5 3.3-2.2 3-5 3-5-1.1-5-3",
  paid: "M5 12l4 4 10-10",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  camera: "M4 7h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
};

// Overview tile with faint bars in the corner, like a chart.
function Tile({ icon, label, value, gold, note }: { icon: string; label: string; value: string; gold?: boolean; note?: string }) {
  return (
    <div className="relative flex flex-col gap-1 overflow-hidden rounded-2xl bg-surface p-4">
      <dt className="flex items-center gap-2 text-sm text-fg-muted">
        <span className={gold ? "text-accent" : "text-fg"}>
          <Icon d={icon} />
        </span>
        {label}
      </dt>
      <dd className={`text-2xl font-bold tabular-nums ${gold ? "tone-high" : ""}`}>{value}</dd>
      {note && <dd className="text-xs text-fg-muted">{note}</dd>}
      <span aria-hidden="true" className="absolute right-4 bottom-0 flex items-end gap-1 opacity-25">
        {[28, 16, 24, 12, 20].map((h, i) => (
          <span key={i} className="w-3 rounded-t bg-surface-strong" style={{ height: h }} />
        ))}
      </span>
    </div>
  );
}

function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center">
      <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-accent">
        <Icon d="M4 7h16v12H4zM8 7V5h8v2M4 12h16" />
      </span>
      <p className="type-h3">{title}</p>
      {children}
    </div>
  );
}

// listing id → photo URL, so every order row can show its item.
const OrderPhotos = createContext<Record<string, string>>({});

function OrderRow({ o, right }: { o: SellerOrder; right: React.ReactNode }) {
  const photo = useContext(OrderPhotos)[o.listing_id];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
      <Link href={`/product/${o.listing_id}`} aria-label={`ดูสินค้า ${o.title}`} className="flex-none">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-14 w-14 rounded-xl bg-surface object-cover" />
        ) : (
          <span aria-hidden="true" className="block h-14 w-14 rounded-xl bg-surface" />
        )}
      </Link>
      <span className="flex min-w-0 flex-[1_1_180px] flex-col">
        <b className="truncate font-semibold">{o.title}</b>
        <span className="text-sm text-fg-muted">
          #{o.id.slice(0, 8).toUpperCase()} · {day(o.released_at ?? o.shipped_at ?? o.created_at)}
        </span>
      </span>
      {right}
    </li>
  );
}

function StatusRight({ o }: { o: SellerOrder }) {
  const st = ORDER_STATUS[o.status];
  return (
    <span className="flex flex-col items-end">
      <b className="tabular-nums">{baht(o.amount)}</b>
      {st && <span className={`tone-${st.tone} text-sm`}>{st.text}</span>}
    </span>
  );
}

// Underlined tabs that scroll sideways on phones.
function TabBar<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} data-tour="seller-tabs" className="no-scrollbar -mb-px flex gap-2 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`min-h-12 flex-none border-b-2 px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
            value === t.id ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// Cover photo: kept in this browser for now (no storage bucket for covers yet).
function useCover(userId: string | undefined) {
  const key = userId ? `revalue.hubCover.${userId}` : null;
  const [cover, setCover] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    try {
      queueMicrotask(() => setCover(localStorage.getItem(key)));
    } catch {}
  }, [key]);
  const save = (v: string | null) => {
    setCover(v);
    if (!key) return;
    try {
      if (v) localStorage.setItem(key, v);
      else localStorage.removeItem(key);
    } catch {}
  };
  return [cover, save] as const;
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function SellerHub() {
  const { actor, ready } = useActor();
  const { orders } = useOrders(actor);
  const { listings } = useMyListings(actor && !actor.demo ? actor.id : undefined);
  const { verified, request } = useVerified(actor?.id);
  const { reviews } = useCommunity();
  const savedIds = useSavedIds(actor && !actor.demo ? actor.id : undefined);
  const saved = useListingsByIds([...savedIds]);
  const [cover, setCover] = useCover(actor?.id);
  const coverInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarNote, setAvatarNote] = useState<{ tone: "fair" | "warn"; text: string } | null>(null);
  const hasAvatar = Boolean(useAvatarUrl(actor?.id));
  const changeAvatar = async (f: File) => {
    if (!actor) return;
    setAvatarBusy(true);
    setAvatarNote(null);
    try {
      await saveAvatar(actor.id, await toResizedDataUrl(f, 400));
      setAvatarNote({ tone: "fair", text: "เปลี่ยนรูปโปรไฟล์แล้ว" });
    } catch (err) {
      setAvatarNote({ tone: "warn", text: (err as Error).message });
    }
    setAvatarBusy(false);
  };
  const [tab, setTab] = useState<Tab>("dashboard");
  const [sub, setSub] = useState<Sub>("orders");
  // Photos of items this account bought (other sellers' listings).
  const boughtIds = (orders ?? []).filter((o) => actor && o.buyer_id === actor.id).map((o) => o.listing_id);
  const bought = useListingsByIds(boughtIds);

  if (!ready) return <div className="min-h-[70vh]" />;
  if (!actor)
    return (
      <div>
        <main className="page-width flex min-h-[60vh] flex-col items-center justify-center gap-4 py-16 text-center">
          <h1 className="type-h1">ร้านของฉัน</h1>
          <p className="text-fg-muted">เข้าสู่ระบบเพื่อดูยอดขายและจัดการร้าน</p>
          <Link href="/login?next=/seller" className="btn-solid">
            เข้าสู่ระบบ
          </Link>
        </main>
      </div>
    );

  const selling = (orders ?? []).filter((o) => o.seller_id === actor.id);
  const buying = (orders ?? []).filter((o) => o.buyer_id === actor.id);
  const s = sellerSummary(selling);
  const pending = selling.filter((o) => PENDING.includes(o.status));
  const unsold = (listings ?? []).filter((l) => (l.status ?? "active") === "active" || l.status === "reserved");
  const mine = reviews.filter((r) => r.sellerId === actor.id);
  const rating = ratingFor(reviews, actor.id);
  const photos: Record<string, string> = {};
  for (const l of [...(listings ?? []), ...(bought ?? [])]) if (l.photoUrl) photos[l.id] = l.photoUrl;

  return (
    <OrderPhotos.Provider value={photos}>
    <div className="pb-16">
      {/* Cover */}
      <div
        className="hub-cover relative h-40 bg-cover bg-center md:h-48"
        style={cover ? { backgroundImage: `linear-gradient(rgba(17,11,34,0.25), rgba(17,11,34,0.25)), url(${cover})` } : undefined}
      >
        <div className="page-width flex justify-end gap-2 pt-4">
          <input
            ref={coverInput}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) setCover(await toResizedDataUrl(f, 1600));
            }}
          />
          <button type="button" onClick={() => coverInput.current?.click()} className="flex min-h-11 items-center gap-2 rounded-xl bg-black/35 px-4 text-sm font-semibold text-white backdrop-blur hover:bg-black/50">
            <Icon d={ICON.camera} />
            {cover ? "เปลี่ยนรูปปก" : "เพิ่มรูปปก"}
          </button>
          <Link href="/settings" className="flex min-h-11 items-center gap-2 rounded-xl bg-black/35 px-4 text-sm font-semibold text-white backdrop-blur hover:bg-black/50">
            <Icon d={ICON.edit} />
            แก้ไขโปรไฟล์
          </Link>
        </div>
      </div>

      <main className="page-width relative -mt-16 flex flex-col gap-6 md:-mt-20">
        {/* Profile card + tabs */}
        <section aria-label="โปรไฟล์ร้าน" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_16px_40px_rgba(0,0,0,0.12)]">
          <div className="flex flex-wrap items-start gap-6 p-6">
            <div className="flex flex-col items-center gap-2">
              <span className="relative rounded-full bg-[linear-gradient(135deg,var(--accent),#ffb36b,var(--fg))] p-[3px]">
                <span className="block rounded-full bg-surface p-1">
                  <Avatar key={String(hasAvatar)} name={actor.name} size={80} userId={actor.id} />
                </span>
                <input
                  ref={avatarInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void changeAvatar(f);
                  }}
                />
                {/* Camera badge on the picture: choose a new profile picture. */}
                <button
                  type="button"
                  onClick={() => avatarInput.current?.click()}
                  disabled={avatarBusy}
                  aria-label={hasAvatar ? "เปลี่ยนรูปโปรไฟล์" : "เพิ่มรูปโปรไฟล์"}
                  title={hasAvatar ? "เปลี่ยนรูปโปรไฟล์" : "เพิ่มรูปโปรไฟล์"}
                  className="absolute -right-1 -bottom-1 flex h-11 w-11 items-center justify-center rounded-full border-2 border-surface bg-inverse text-on-inverse hover:opacity-90 disabled:opacity-60"
                >
                  <Icon d={ICON.camera} />
                </button>
              </span>
              {avatarBusy && <span className="text-sm text-fg-muted">กำลังอัปโหลด…</span>}
              {avatarNote && (
                <span role="status" className={`tone-${avatarNote.tone} max-w-40 text-center text-sm font-medium`}>
                  {avatarNote.text}
                </span>
              )}
              {hasAvatar && !avatarBusy && (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center text-sm underline underline-offset-2"
                  onClick={async () => {
                    try {
                      await removeAvatar(actor.id);
                      setAvatarNote({ tone: "fair", text: "ลบรูปโปรไฟล์แล้ว" });
                    } catch (err) {
                      setAvatarNote({ tone: "warn", text: (err as Error).message });
                    }
                  }}
                >
                  ลบรูป
                </button>
              )}
            </div>
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <h1 className="type-h2">{actor.name}</h1>
                <span className="tone-high flex items-center gap-1 font-semibold">
                  <span className="sr-only">คะแนนร้าน </span>
                  {rating.count ? rating.average.toFixed(1) : "0.0"}
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z" />
                  </svg>
                </span>
                <VerifiedBadge verified={verified} />
              </div>
              <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <div className="flex gap-1">
                  <dt className="text-fg-muted">ระดับผู้ขาย:</dt>
                  <dd className="font-semibold">{sellerLevel(s.soldCount)}</dd>
                </div>
                <div className="flex gap-1">
                  <dt className="text-fg-muted">สินค้าทั้งหมด:</dt>
                  <dd className="font-semibold tabular-nums">{actor.demo ? "-" : (listings?.length ?? 0)}</dd>
                </div>
                <div className="flex gap-1">
                  <dt className="text-fg-muted">ขายแล้ว:</dt>
                  <dd className="font-semibold tabular-nums">{s.soldCount}</dd>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-surface-strong px-4 py-2">
                  <dt className="text-fg-muted">รอโอนเข้าบัญชี:</dt>
                  <dd className="tone-high font-bold tabular-nums underline underline-offset-2">{baht(s.transferring)}</dd>
                </div>
              </dl>
            </div>
            {verified ? (
              <Link href={`/shop/${actor.id}`} className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-strong px-4 text-sm font-semibold hover:bg-page">
                <Icon d={ICON.eye} />
                ดูหน้าร้าน
              </Link>
            ) : (
              <Link href="/seller/verify" className="btn-solid min-h-11 px-4 text-sm">
                ยืนยันตัวตนเพื่อเปิดร้าน
              </Link>
            )}
          </div>
          <div className="border-t border-line bg-[color-mix(in_srgb,var(--surface-strong)_60%,transparent)] px-2">
            <TabBar tabs={TABS} value={tab} onChange={setTab} label="ส่วนของร้าน" />
          </div>
        </section>

        {!verified && (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line-strong p-6">
            <p className={`flex-[1_1_280px] ${request?.status === "rejected" ? "tone-warn font-semibold" : ""}`}>
              {request?.status === "pending"
                ? "ส่งเอกสารยืนยันตัวตนแล้ว · ทีมงานตรวจภายใน 1 วันทำการ"
                : request?.status === "rejected"
                  ? `ยืนยันตัวตนไม่ผ่าน: ${request.reason ?? "เอกสารไม่ชัด"} · ส่งใหม่ได้`
                  : "ยืนยันตัวตนด้วยบัตรประชาชน เพื่อเปิดหน้าร้าน และให้ผู้ซื้อเห็นป้าย “ยืนยันตัวตนแล้ว”"}
            </p>
            {request?.status !== "pending" && (
              <Link href="/seller/verify" className="btn-solid">
                {request ? "ส่งเอกสารใหม่" : "ยืนยันตัวตน"}
              </Link>
            )}
          </div>
        )}

        {/* ── Dashboard ── */}
        {tab === "dashboard" && (
          <>
            <div role="note" className="flex items-center gap-4 rounded-2xl border border-accent/50 bg-surface px-4 py-2">
              <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-accent/15 text-accent">
                <Icon d={ICON.bell} />
              </span>
              <p className="text-sm">
                <b className="tone-high">ขั้นตอนการรับเงิน:</b> เมื่อผู้ซื้อยืนยันรับของ หรือครบเวลาโดยไม่มีเคส ระบบโอนเข้าบัญชีอัตโนมัติภายใน 1–2 วันทำการ ไม่ต้องกดถอน
              </p>
            </div>

            <section aria-labelledby="overview" data-tour="seller-overview" className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 id="overview" className="type-h3">
                  ภาพรวม
                </h2>
                {orders !== null && (
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <b className={s.balanced ? "tone-fair" : "tone-warn"}>{s.balanced ? "✓ ยอดตรงกัน" : "ยอดไม่ตรง"}</b>
                    <span className="text-fg-muted tabular-nums">
                      ยอดขายรวม {baht(s.soldTotal)} = โอนแล้ว {baht(s.paidOut)} + รอโอน {baht(s.transferring)}
                    </span>
                    {!s.balanced && <span className="tone-warn">· แจ้งทีมซัพพอร์ตจากแชตของคำสั่งซื้อนั้น</span>}
                  </p>
                )}
              </div>
              {orders === null ? (
                <div className="min-h-24" />
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <Tile icon={ICON.hold} label="เงินถูกกักไว้" value={baht(s.pendingTotal)} note={`${s.pendingCount} ชิ้น · รอดำเนินการ`} />
                    <Tile icon={ICON.transfer} label="รอโอน" value={baht(s.transferring)} note="อัตโนมัติ 1–2 วันทำการ" />
                    <Tile icon={ICON.total} label="ยอดขายรวม" value={baht(s.soldTotal)} gold note={`${s.soldCount} ชิ้น`} />
                    <Tile icon={ICON.paid} label="โอนแล้ว" value={baht(s.paidOut)} />
                  </dl>
                </>
              )}
            </section>

            <section aria-labelledby="lists" className="flex flex-col gap-2">
              <div className="flex flex-wrap items-end justify-between gap-x-6 border-b border-line">
                <h2 id="lists" className="type-h3 pb-2">
                  ภาพรวมรายการ
                </h2>
                <TabBar
                  label="ภาพรวมรายการ"
                  value={sub}
                  onChange={setSub}
                  tabs={[
                    { id: "orders", label: `สถานะคำสั่งซื้อ (${pending.length})` },
                    { id: "sold", label: `ประวัติยอดขาย (${s.soldCount})` },
                    { id: "payouts", label: `สถานะการโอนเงิน (${s.payouts.length})` },
                  ]}
                />
              </div>
              {sub === "orders" &&
                (pending.length ? (
                  <ul className="flex flex-col divide-y divide-line">
                    {pending.map((o) => (
                      <OrderRow key={o.id} o={o} right={<StatusRight o={o} />} />
                    ))}
                  </ul>
                ) : (
                  <Empty title="ยังไม่มีคำสั่งซื้อที่รอดำเนินการ" />
                ))}
              {sub === "sold" &&
                (s.payouts.length ? (
                  <ul className="flex flex-col divide-y divide-line">
                    {s.payouts.map((o) => (
                      <OrderRow key={o.id} o={o} right={<b className="tabular-nums">{baht(o.amount)}</b>} />
                    ))}
                  </ul>
                ) : (
                  <Empty title="ยังไม่มีของที่ขายออก" />
                ))}
              {sub === "payouts" &&
                (s.payouts.length ? (
                  <ul className="flex flex-col divide-y divide-line">
                    {s.payouts.map((o) => {
                      const p = PAYOUT_LABEL[o.payout_status ?? "none"];
                      return (
                        <OrderRow
                          key={o.id}
                          o={o}
                          right={
                            <span className="flex flex-col items-end">
                              <b className="tabular-nums">{baht(o.payout_amount ?? o.amount)}</b>
                              <span className={`tone-${p.tone} text-sm`}>{p.text}</span>
                            </span>
                          }
                        />
                      );
                    })}
                  </ul>
                ) : (
                  <Empty title="ยังไม่มีการโอนเงิน" />
                ))}
            </section>
          </>
        )}

        {/* ── My listings ── */}
        {tab === "listings" && (
          <section aria-label="รายการของฉัน" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="type-h3">ของที่กำลังขาย ({unsold.length})</h2>
              <div className="flex flex-wrap gap-2">
                <Link href="/my-listings" className="btn-outline min-h-11 px-4 text-sm">
                  แก้ราคา / ลบประกาศ
                </Link>
                {verified ? (
                  <Link href="/sell" className="btn-solid min-h-11 px-4 text-sm">
                    + ลงขาย
                  </Link>
                ) : (
                  <Link href="/seller/verify" className="btn-solid min-h-11 px-4 text-sm">
                    ยืนยันตัวตนเพื่อลงขาย
                  </Link>
                )}
              </div>
            </div>
            {actor.demo ? (
              <Empty title="โหมดตัวอย่างยังไม่มีประกาศของคุณ">
                <p className="text-sm text-fg-muted">ลองลงขายเมื่อเชื่อมต่อฐานข้อมูลแล้ว</p>
              </Empty>
            ) : unsold.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {unsold.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
                    <Link href={`/product/${l.id}`} className="flex min-w-0 flex-[1_1_220px] flex-col hover:underline">
                      <b className="truncate font-semibold">{l.title}</b>
                      <span className="text-sm text-fg-muted">{l.status === "reserved" ? "มีคนกำลังซื้อ" : "กำลังขาย"}</span>
                    </Link>
                    <b className="tabular-nums">{baht(l.price)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="ไม่มีของที่ค้างขาย">
                <Link href="/sell" className="btn-solid">
                  ลงขายด้วยรูปเดียว
                </Link>
              </Empty>
            )}
          </section>
        )}

        {/* ── Payout options ── */}
        {tab === "payout" && (
          <section aria-label="ตัวเลือกการรับเงิน" className="grid-12 items-start gap-y-4">
            <div className="col-span-full lg:col-span-8">
              <PayoutInfoForm />
            </div>
            <div className="col-span-full flex flex-col gap-2 rounded-2xl border border-line p-6 text-sm lg:col-span-4">
              <p className="text-fg-muted">รอโอนเข้าบัญชีตอนนี้</p>
              <p className="tone-high text-3xl font-bold tabular-nums">{baht(s.transferring)}</p>
              <p className="text-fg-muted">โอนแล้วทั้งหมด {baht(s.paidOut)}</p>
              <ol className="mt-2 list-decimal space-y-1 border-t border-line pt-4 pl-6">
                <li>ผู้ซื้อจ่าย เงินถูกกักไว้ในระบบ</li>
                <li>คุณส่งของพร้อมรูปพัสดุในแชต</li>
                <li>ผู้ซื้อยืนยันรับ หรือครบเวลาโดยไม่มีเคส</li>
                <li>ระบบโอนเข้าบัญชีนี้ ภายใน 1–2 วันทำการ</li>
              </ol>
            </div>
          </section>
        )}

        {/* ── My purchases ── */}
        {tab === "purchases" && (
          <section aria-label="การซื้อของฉัน" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="type-h3">ของที่ฉันซื้อ ({buying.length})</h2>
              <Link href="/orders" className="btn-outline min-h-11 px-4 text-sm">
                ดูคำสั่งซื้อทั้งหมด
              </Link>
            </div>
            {buying.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {buying.map((o) => (
                  <OrderRow key={o.id} o={o} right={<StatusRight o={o} />} />
                ))}
              </ul>
            ) : (
              <Empty title="ยังไม่มีการซื้อ">
                <Link href="/#listings" className="btn-solid">
                  ไปเลือกของ
                </Link>
              </Empty>
            )}
          </section>
        )}

        {/* ── Saved ── */}
        {tab === "saved" && (
          <section aria-label="รายการโปรดของฉัน" className="flex flex-col gap-4">
            <h2 className="type-h3">รายการโปรด ({saved?.length ?? 0})</h2>
            {saved && saved.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {saved.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
                    <Link href={`/product/${l.id}`} className="flex min-w-0 flex-[1_1_220px] flex-col hover:underline">
                      <b className="truncate font-semibold">{l.title}</b>
                      <span className="text-sm text-fg-muted">{l.seller.name}</span>
                    </Link>
                    <b className="tabular-nums">{baht(l.price)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="ยังไม่มีรายการโปรด">
                <p className="text-sm text-fg-muted">กดหัวใจที่สินค้าเพื่อเก็บไว้ดูทีหลัง</p>
              </Empty>
            )}
          </section>
        )}

        {/* ── Reviews ── */}
        {tab === "reviews" && (
          <section aria-label="รีวิวของฉัน" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-4">
              <p className="tone-high text-5xl font-bold tabular-nums">{rating.count ? rating.average.toFixed(1) : "-"}</p>
              <div className="flex flex-col gap-1 pb-1">
                {rating.count > 0 && <Stars value={rating.average} size={20} />}
                <span className="text-sm text-fg-muted">{rating.count} รีวิว</span>
              </div>
            </div>
            {mine.length ? (
              <ul className="flex flex-col divide-y divide-line">
                {mine.map((r) => (
                  <li key={r.id} className="flex flex-col gap-2 py-4">
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Stars value={r.rating} />
                      <b className="font-semibold">{r.buyerName}</b>
                      <span className="text-sm text-fg-muted">{day(r.createdAt)}</span>
                    </span>
                    {r.text && <p>{r.text}</p>}
                    <p className="text-sm text-fg-muted">ซื้อ: {r.listingTitle}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="ยังไม่มีรีวิว">
                <p className="text-sm text-fg-muted">ผู้ซื้อรีวิวได้หลังยืนยันรับของ</p>
              </Empty>
            )}
          </section>
        )}

      </main>
    </div>
    </OrderPhotos.Provider>
  );
}
