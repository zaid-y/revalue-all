"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { HOLD_HOURS } from "@/lib/config";
import { useWallet } from "@/lib/wallet";
import { COIN, formatCoins } from "@/lib/walletRules";
import { useListing, useListings, useUser } from "@/lib/data";
import { CATEGORY_GROUPS, formatBaht, priceBadge } from "@/lib/listings";
import Breadcrumb from "./Breadcrumb";
import ListingCard from "./ListingCard";
import ProductGallery from "./ProductGallery";
import EditListingDialog from "./EditListing";
import SaveButton from "./SaveButton";
import { ChatWithSeller, SellerShopLink } from "./ChatWithSeller";
import ShareButton from "./ShareButton";

type Checkout = { orderId: string; qrUrl: string | null; expiresAt?: string; price?: number; fee?: number; total?: number };

function PromptPayDialog({ checkout, onClose }: { checkout: Checkout; onClose: () => void }) {
  const router = useRouter();
  const [status, setStatus] = useState("awaiting_payment");

  // Poll the order until Opn reports the payment (or it expires).
  useEffect(() => {
    const t = setInterval(async () => {
      // A dropped connection just waits for the next round.
      const res = await fetch(`/api/orders/${checkout.orderId}`).catch(() => null);
      if (!res?.ok) return;
      const order = (await res.json().catch(() => null))?.order;
      if (!order) return;
      setStatus(order.status);
      if (order.status !== "awaiting_payment") {
        clearInterval(t);
        if (order.status === "held") router.push("/orders");
      }
    }, 4000);
    return () => clearInterval(t);
  }, [checkout.orderId, router]);

  // Closing an unpaid QR cancels the order, so the item doesn't stay "being bought" until the QR expires.
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const close = async () => {
    if (status !== "awaiting_payment") return onClose();
    setClosing(true);
    setCloseError(null);
    const res = await fetch(`/api/orders/${checkout.orderId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setClosing(false);
    if (!res?.ok) return setCloseError(data.error ?? "ยกเลิกไม่สำเร็จ ลองใหม่อีกครั้ง");
    if (data.order?.status === "held") return router.push("/orders"); // paid just before cancelling
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pp-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl bg-page p-6 text-center text-fg shadow-[0_24px_60px_rgba(0,0,0,0.25)]">
        <h2 id="pp-title" className="type-h2">
          สแกนจ่ายด้วย PromptPay
        </h2>
        {checkout.total != null && (
          <p>
            <b className="text-2xl">฿{formatBaht(checkout.total)}</b>
          </p>
        )}
        {checkout.qrUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={checkout.qrUrl} alt="QR PromptPay สำหรับชำระเงิน" className="w-64 rounded-xl border border-line bg-white p-2" />
        ) : (
          <p className="text-fg-muted">ไม่พบ QR ลองใหม่อีกครั้ง</p>
        )}
        <p aria-live="polite" className="text-sm text-fg-muted">
          {status === "awaiting_payment" && "รอการชำระเงิน… หน้านี้จะไปต่อเองเมื่อจ่ายแล้ว"}
          {status === "cancelled" && "การชำระเงินหมดเวลาหรือไม่สำเร็จ สินค้ากลับไปขายตามปกติ"}
        </p>
        {closeError && (
          <p role="alert" className="tone-warn text-sm">
            {closeError}
          </p>
        )}
        <button type="button" className="btn-outline w-full" onClick={close} disabled={closing}>
          {status === "awaiting_payment" ? (closing ? "กำลังยกเลิก…" : "ยกเลิก ไม่ซื้อแล้ว") : "ปิด"}
        </button>
      </div>
    </div>
  );
}

// Nike-style expandable section with a line under it.
function Accordion({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details className="group border-b border-line" open={defaultOpen}>
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="flex-none transition-transform group-open:rotate-180">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="pb-6 text-base">{children}</div>
    </details>
  );
}

export default function ProductView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { listing, reload } = useListing(id);
  const { listings: all } = useListings();
  const { user } = useUser();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<"promptpay" | "coins">("promptpay");
  // In person: pay each other on the spot, no money through ReValue. Shipping: held payment as before.
  const [way, setWay] = useState<"meet" | "ship">("meet");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const wallet = useWallet(); // coin balance for "pay with coins"; an error just means signed out

  // The listing loads in the browser, so put its name in the tab title once it arrives.
  const title = listing?.title;
  useEffect(() => {
    if (title) document.title = `${title} · ReValue`;
  }, [title]);

  if (listing === undefined) return <main className="min-h-[60vh]" />;

  if (!listing) {
    return (
      <main className="page-width py-16 text-center">
        <h1 className="type-h1">ไม่พบสินค้านี้</h1>
        <p className="mt-2 text-fg-muted">ประกาศอาจถูกลบหรือขายไปแล้ว</p>
        <Link href="/" className="btn-solid mt-6">
          กลับหน้าแรก
        </Link>
      </main>
    );
  }

  const badge = priceBadge(listing.price, listing.marketLow, listing.marketHigh);
  const isMine = Boolean(user && listing.sellerId === user.id);
  const unavailable = listing.status && listing.status !== "active";
  const group = CATEGORY_GROUPS.find((g) => g.categories.includes(listing.category));

  // "You may also like": same category first, then the rest of its group.
  const others = (all ?? []).filter((l) => l.id !== listing.id && (l.status ?? "active") === "active");
  const related = [
    ...others.filter((l) => l.category === listing.category),
    ...others.filter((l) => l.category !== listing.category && group?.categories.includes(l.category)),
  ].slice(0, 4);

  const buy = async (method: "promptpay" | "coins" = "promptpay") => {
    if (!user) {
      router.push(`/login?next=/product/${id}`);
      return;
    }
    setBusy(true);
    setError(null);
    // A dropped connection or a non-JSON error page must not leave the button stuck on "กำลังสร้าง…".
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId: listing.id, method }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setError(data.error ?? (res ? "ซื้อไม่สำเร็จ ลองใหม่อีกครั้ง" : "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่"));
      return;
    }
    if (data.paid) {
      // Paid with coins: nothing to scan, the order is already paid and held.
      router.push("/orders");
      return;
    }
    setCheckout(data);
  };

  const total = listing.price; // no fee on top for the buyer: ReValue's 5% comes out of the seller's payout
  const canBuy = !busy && !isMine && !listing.sample && !unavailable;
  const enoughCoins = wallet.ready && !wallet.error && wallet.balance.available >= total;

  let buyLabel = method === "coins" ? `ซื้อเลย · ${formatCoins(total)} ${COIN}` : `ซื้อเลย · ฿${formatBaht(total)}`;
  if (listing.sample) buyLabel = "ประกาศตัวอย่าง ซื้อไม่ได้";
  else if (isMine) buyLabel = "นี่คือประกาศของคุณ";
  else if (unavailable) buyLabel = listing.status === "sold" ? "ขายแล้ว" : "มีคนกำลังซื้ออยู่";
  else if (busy) buyLabel = "กำลังสร้างการชำระเงิน…";

  return (
    <main className="pb-16">
      <div className="page-width pt-8">
        <div>
          <Breadcrumb
            items={[
              ...(group ? [{ label: group.name, href: `/browse?group=${encodeURIComponent(group.name)}` }] : []),
              { label: listing.category, href: `/browse?cat=${encodeURIComponent(listing.category)}` },
              { label: listing.title },
            ]}
          />

          {/* Phones: title, photo, details (like Nike). Desktop: photo left, title and details right. */}
          <div className="mt-6 grid-12 gap-y-6">
            <div className="col-span-full lg:col-span-5 lg:col-start-8 lg:row-start-1">
              <div className="flex items-start justify-between gap-4">
                <h1 className="type-h1">{listing.title}</h1>
                {!listing.sample && <SaveButton listingId={listing.id} className="mt-1 flex-none" />}
              </div>
              <p className="mt-1 text-fg-muted">
                {listing.category} · สภาพ{listing.condition}
              </p>
              <p className="mt-4 text-2xl font-semibold">฿{formatBaht(listing.price)}</p>
              <p className="mt-1 text-base">
                <span className={`tone-${badge.tone} font-semibold`}>{badge.label}</span>
                <span className="text-fg-muted">
                  {" "}
                  · ช่วงราคาตลาด ฿{formatBaht(listing.marketLow)}–฿{formatBaht(listing.marketHigh)} (AI ประมาณการ)
                </span>
              </p>
            </div>

            <section aria-label="รูปสินค้า" data-tour="gallery" className="col-span-full lg:sticky lg:top-24 lg:col-span-7 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
              <ProductGallery key={listing.id} photoUrl={listing.photoUrl} title={listing.title} />
            </section>

            <div className="col-span-full flex flex-col gap-6 lg:col-span-5 lg:col-start-8 lg:row-start-2">
              {badge.tone === "warn" && (
                <p className="flex gap-4 rounded-lg bg-surface p-4 text-base">
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="tone-warn mt-1 flex-none">
                    <path d="M12 3l10 18H2z" />
                    <path d="M12 10v4M12 17.5v.5" />
                  </svg>
                  <span>
                    <b className="tone-warn">ราคานี้ถูกกว่าตลาดมากผิดปกติ</b> ถ้าผู้ขายชวนให้โอนเงินหรือคุยนอกระบบ อย่าทำตาม และกดรายงานได้เลย
                  </span>
                </p>
              )}

              {/* The total up front; the breakdown one tap away. */}
              <details className="group rounded-lg border border-line p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  <span>
                    ยอดชำระ ฿{formatBaht(total)} <span className="font-normal text-fg-muted">ไม่มีค่าธรรมเนียมเพิ่ม</span>
                  </span>
                  <span className="flex flex-none items-center gap-1 text-sm font-medium text-fg-muted">
                    รายละเอียด
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </span>
                </summary>
                <dl className="mt-4 flex flex-col gap-2 text-base">
                  <div className="flex justify-between gap-4">
                    <dt className="text-fg-muted">ราคาสินค้า</dt>
                    <dd>฿{formatBaht(listing.price)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="flex-none text-fg-muted">ค่าส่ง</dt>
                    <dd className="text-right">{way === "meet" ? "ไม่มี นัดรับที่โรงเรียน" : "ตกลงกับผู้ขายในแชต"}</dd>
                  </div>
                  <div className="mt-1 flex justify-between gap-4 border-t border-line pt-2 font-semibold">
                    <dt>ยอดชำระ</dt>
                    <dd>฿{formatBaht(total)}</dd>
                  </div>
                  <p className="text-sm text-fg-muted">
                    {way === "meet"
                      ? "จ่ายให้ผู้ขายตอนเจอกัน หลังดูของแล้ว"
                      : "เงินถูกกักไว้ในระบบจนคุณยืนยันรับของ ถ้าไม่ได้ของหรือของไม่ตรงประกาศ ได้เงินคืนเต็มจำนวน"}
                  </p>
                </dl>
              </details>

              <div data-tour="buy" className="flex flex-col gap-4">
                {error &&<p className="tone-warn rounded-lg bg-surface p-4 text-sm">{error}</p>}
                {canBuy && (
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 text-sm font-semibold">รับของแบบไหน</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(["meet", "ship"] as const).map((w) => (
                        <label
                          key={w}
                          className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-line text-sm font-medium has-[:checked]:border-fg has-[:checked]:bg-fg has-[:checked]:text-page has-[:focus-visible]:outline-2"
                        >
                          <input type="radio" name="way" value={w} checked={way === w} onChange={() => setWay(w)} className="sr-only" />
                          {w === "meet" ? "นัดรับที่โรงเรียน" : "ส่งพัสดุ"}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                {canBuy && way === "meet" && (
                  <div className="flex flex-col gap-2 rounded-lg bg-surface p-4 text-base">
                    <b>นัดรับอย่างปลอดภัย</b>
                    <ul className="list-disc space-y-1 pl-6 text-sm">
                      <li>นัดเจอในโรงเรียนหรือที่สาธารณะ</li>
                      <li>ดูของให้ครบก่อน แล้วค่อยจ่ายเงินสดหรือ PromptPay ตอนนั้น</li>
                      <li>อย่าโอนเงินก่อนเจอกัน</li>
                      <li>นัดรับสำหรับนักเรียนโรงเรียนเดียวกัน ถ้าอยู่คนละที่ ให้เลือกส่งพัสดุ</li>
                    </ul>
                    <p className="text-sm text-fg-muted">กดแชตกับผู้ขายด้านล่างเพื่อนัดวันและที่</p>
                  </div>
                )}
                {canBuy && way === "ship" && (
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 text-sm font-semibold">จ่ายด้วย</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(["promptpay", "coins"] as const).map((m) => (
                        <label
                          key={m}
                          className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-line text-sm font-medium has-[:checked]:border-fg has-[:checked]:bg-fg has-[:checked]:text-page has-[:focus-visible]:outline-2"
                        >
                          <input type="radio" name="pay" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
                          {m === "promptpay" ? "PromptPay" : COIN}
                        </label>
                      ))}
                    </div>
                    {method === "coins" && user && wallet.ready && !wallet.error && (
                      <p className="text-sm text-fg-muted">
                        มี {formatCoins(wallet.balance.available)} {COIN}
                        {!enoughCoins && (
                          <>
                            {" "}
                            · ไม่พอ{" "}
                            <Link href="/wallet/topup" className="font-medium text-fg underline underline-offset-2">
                              เติม{COIN}
                            </Link>
                          </>
                        )}
                      </p>
                    )}
                  </fieldset>
                )}
                {isMine && !unavailable ? (
                  // The seller's own listing: edit it instead of a greyed-out buy button.
                  <button type="button" className="btn-solid min-h-16 w-full gap-2 text-base" onClick={() => setEditing(true)}>
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 20h4L19 9l-4-4L4 16z" />
                      <path d="M13.5 6.5l4 4" />
                    </svg>
                    แก้ไขประกาศ
                  </button>
                ) : canBuy && way === "meet" ? null : (
                  <button
                    type="button"
                    className="btn-solid min-h-16 w-full text-base disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={() => buy(method)}
                    disabled={!canBuy || (method === "coins" && Boolean(user) && wallet.ready && !enoughCoins)}
                  >
                    {buyLabel}
                  </button>
                )}
                <ChatWithSeller listing={listing} className="min-h-16 w-full text-base" />
                <ShareButton
                  title={listing.title}
                  className="mx-auto flex min-h-11 items-center gap-2 px-4 text-sm font-medium underline-offset-4 hover:underline"
                />
              </div>

              <div className="flex flex-col gap-4 text-base">
                <p className="whitespace-pre-line">{listing.description}</p>
                <ul className="list-disc space-y-1 pl-6">
                  <li>หมวด: {listing.category}</li>
                  <li>สภาพ: {listing.condition}</li>
                  {listing.weightKg ? <li>น้ำหนักประมาณ {listing.weightKg} กก.</li> : null}
                </ul>
              </div>

              <div className="border-t border-line">
                <Accordion title="ผู้ขาย" defaultOpen>
                  <div className="flex items-center gap-2">
                    <div aria-hidden="true" className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-surface font-semibold">
                      {listing.seller.name.replace(/[[\]]/g, "").charAt(0) || "ผ"}
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="font-semibold">{isMine ? "คุณ (ประกาศของคุณ)" : listing.seller.name}</span>
                      <span className="text-sm text-fg-muted">ขายสำเร็จ {listing.seller.sales} ครั้ง</span>
                    </div>
                  </div>
                  <p className={`mt-4 flex items-center gap-2 text-sm font-semibold ${listing.seller.verified ? "tone-fair" : "tone-warn"}`}>
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      {listing.seller.verified ? <path d="M5 12l5 5 9-10" /> : <path d="M12 7v6M12 16.5v.5" />}
                    </svg>
                    {listing.seller.verified ? "ยืนยันตัวตนแล้ว" : "ยังไม่ยืนยันตัวตน"}
                  </p>
                  <SellerShopLink listing={listing} />
                </Accordion>
                <Accordion title="การจ่ายเงินและการคืนเงิน">
                  <ul className="list-disc space-y-1 pl-6">
                    <li>นัดรับที่โรงเรียน: จ่ายให้ผู้ขายตอนเจอกัน หลังดูของแล้ว อย่าโอนก่อนเจอกัน</li>
                    <li>ส่งพัสดุ: จ่ายผ่าน PromptPay หรือ{COIN}ในระบบ เงินถูกกักไว้จนคุณยืนยันรับของ</li>
                    <li>ตรวจสินค้าได้ {HOLD_HOURS} ชม. หลังผู้ขายส่งของ ถ้าไม่มีเคลม ระบบปล่อยเงินให้ผู้ขายอัตโนมัติ</li>
                    <li>ถ้าของที่ส่งพัสดุไม่มาหรือไม่ตรงคำอธิบาย เปิดเคสขอคืนเงินได้</li>
                  </ul>
                  <Link href="/terms" className="mt-4 inline-block font-medium underline underline-offset-2">
                    อ่านข้อตกลงและนโยบายคืนเงิน
                  </Link>
                </Accordion>
              </div>
            </div>
          </div>
        </div>

        {related.length > 0 && (
          <section aria-labelledby="related-title" className="pt-16">
            <h2 id="related-title" className="type-h2">
              สินค้าที่คุณอาจสนใจ
            </h2>
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 lg:gap-x-6">
              {related.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          </section>
        )}
      </div>

      {editing && <EditListingDialog listing={listing} onClose={() => setEditing(false)} onSaved={reload} />}

      {checkout && (
        <PromptPayDialog
          checkout={checkout}
          onClose={() => {
            setCheckout(null);
            reload(); // back to "for sale" once the unpaid order is cancelled
          }}
        />
      )}
    </main>
  );
}
