"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  addReview,
  markInboxSeen,
  markRead,
  orderAction,
  orderForThread,
  postReceived,
  postShipped,
  reportSupport,
  sendImage,
  sendText,
  useActor,
  useCommunity,
  useOrders,
  type Actor,
  type Message,
  type Thread,
} from "@/lib/community";
import { formatBaht } from "@/lib/listings";
import { SUPPORT_TOPICS, type SellerOrder } from "@/lib/sellerRules";
import { toResizedDataUrl } from "@/lib/image";
import ChatSidebar from "@/components/ChatSidebar";
import { Avatar, PhotoPicker, StarInput, when } from "@/components/CommunityParts";
import { trackingInput } from "@/lib/inputRules";

const ORDER_LABEL: Record<SellerOrder["status"], { text: string; tone: string }> = {
  awaiting_payment: { text: "รอชำระเงิน", tone: "neutral" },
  held: { text: "ชำระแล้ว · เงินถูกกักไว้ รอผู้ขายส่งของ", tone: "high" },
  shipped: { text: "ส่งของแล้ว · รอผู้ซื้อยืนยันรับ", tone: "high" },
  released: { text: "ผู้ซื้อรับของแล้ว · ปล่อยเงินให้ผู้ขาย", tone: "fair" },
  dispute: { text: "เปิดเคสแล้ว · ทีมงานกำลังตรวจ", tone: "warn" },
  refunded: { text: "คืนเงินผู้ซื้อแล้ว", tone: "neutral" },
  cancelled: { text: "ยกเลิก", tone: "neutral" },
};

// ─── Messages ───────────────────────────────────────────────────────────────

function EventCard({ m, thread }: { m: Message; thread: Thread }) {
  if (m.kind === "shipped")
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-line-strong bg-page p-4">
        <p className="tone-fair font-semibold">ผู้ขายยืนยันส่งสินค้าแล้ว</p>
        <p className="text-sm">
          เลขพัสดุ <b className="tabular-nums">{m.tracking}</b>
        </p>
        {m.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.image} alt={`รูปพัสดุ ${thread.listingTitle}`} className="max-h-64 w-full max-w-80 rounded-xl object-cover" />
        )}
      </div>
    );
  if (m.kind === "received")
    return (
      <div className="rounded-2xl border border-line-strong bg-page p-4">
        <p className="tone-fair font-semibold">ผู้ซื้อยืนยันรับสินค้าแล้ว</p>
        <p className="text-sm text-fg-muted">ระบบปล่อยเงินให้ผู้ขาย และโอนเข้าบัญชีภายใน 1–2 วันทำการ</p>
      </div>
    );
  return (
    <div className="rounded-2xl border border-line-strong bg-page p-4">
      <p className="tone-high font-semibold">แจ้งทีมซัพพอร์ตแล้ว</p>
      <p className="text-sm text-fg-muted">{m.text} · ทีมงานจะตอบภายใน 24 ชั่วโมง</p>
    </div>
  );
}

function Bubble({ m, me, thread }: { m: Message; me: string; thread: Thread }) {
  const mine = m.from === me;
  const who = m.from === thread.sellerId ? thread.sellerName : thread.buyerName;
  const event = m.kind === "shipped" || m.kind === "received" || m.kind === "support";
  return (
    <li className={`flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
      <span className="text-xs text-fg-muted">
        {mine ? "คุณ" : who} · {when(m.at)}
      </span>
      {event ? (
        <div className="w-full max-w-[85%]">
          <EventCard m={m} thread={thread} />
        </div>
      ) : m.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m.image} alt={`รูปจาก${mine ? "คุณ" : who}`} className="max-h-64 max-w-[70%] rounded-2xl border border-line object-cover" />
      ) : (
        <p className={`max-w-[85%] rounded-2xl px-4 py-2 whitespace-pre-line ${mine ? "bg-inverse text-on-inverse" : "bg-surface"}`}>{m.text}</p>
      )}
    </li>
  );
}

function Composer({ thread, me }: { thread: Thread; me: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const id = useId();
  const send = async () => {
    if (!text.trim()) return;
    const sent = text;
    setText(""); // clear at once so a double press doesn't send twice
    setError(null);
    try {
      await sendText(thread.id, me, sent);
    } catch (e) {
      setText(sent);
      setError((e as Error).message);
    }
  };
  return (
    <form
      className="flex flex-col gap-2 border-t border-line pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label htmlFor={id} className="sr-only">
        พิมพ์ข้อความ
      </label>
      <div className="flex items-end gap-2">
        <button type="button" aria-label="ส่งรูป" className="btn-outline min-h-12 w-12 flex-none px-0" onClick={() => file.current?.click()}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="9" cy="10" r="2" />
            <path d="M21 16l-5-5-8 8" />
          </svg>
        </button>
        <textarea
          id={id}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="พิมพ์ข้อความ… (Shift+Enter ขึ้นบรรทัดใหม่)"
          className="field max-h-40 min-h-12 flex-1 resize-y py-2"
        />
        <button type="submit" className="btn-solid min-h-12 flex-none px-6" disabled={!text.trim()}>
          ส่ง
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            await sendImage(thread.id, me, await toResizedDataUrl(f, 900));
          } catch (err) {
            setError((err as Error).message || "ส่งรูปไม่สำเร็จ");
          }
        }}
      />
      {error && (
        <p role="alert" className="tone-warn text-sm">
          {error}
        </p>
      )}
      <p className="text-xs text-fg-muted">อย่าโอนเงินก่อนเจอกันหรือก่อนได้ของ ถ้าส่งพัสดุ ระบบคุ้มครองเฉพาะการจ่ายในเว็บ</p>
    </form>
  );
}

// ─── Order actions ──────────────────────────────────────────────────────────

function ShipForm({ actor, order, thread, done }: { actor: Actor; order: SellerOrder; thread: Thread; done: () => void }) {
  const [tracking, setTracking] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ tracking?: string; photo?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const tid = useId();
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const t = tracking.trim();
        const next = { tracking: t.length < 6 ? "ใส่เลขพัสดุ อย่างน้อย 6 ตัว" : undefined, photo: photo ? undefined : "แนบรูปพัสดุก่อนส่ง" };
        setErrors(next);
        if (next.tracking || next.photo) {
          const form = e.currentTarget;
          setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
          return;
        }
        setBusy(true);
        try {
          await orderAction(actor, order, { action: "ship", trackingNumber: t });
        } catch (err) {
          setErrors({ form: (err as Error).message });
          setBusy(false);
          return;
        }
        // The order is shipped now. If the chat card fails, still move on: retrying would try to ship twice.
        await postShipped(thread.id, actor.id, t, photo!).catch(() => {});
        setBusy(false);
        done();
      }}
    >
      <h3 className="type-h3">ยืนยันการส่งสินค้า</h3>
      <div className="flex flex-col gap-2">
        <label htmlFor={tid} className="font-semibold">
          เลขพัสดุ
        </label>
        <input
          id={tid}
          className="field"
          value={tracking}
          autoCapitalize="characters"
          autoComplete="off"
          onChange={(e) => setTracking(trackingInput(e.target.value))}
          aria-invalid={Boolean(errors.tracking)}
          aria-describedby={errors.tracking ? `${tid}-e` : undefined}
          placeholder="เช่น TH0123456789"
        />
        {errors.tracking && (
          <p id={`${tid}-e`} className="tone-warn text-sm font-medium">
            {errors.tracking}
          </p>
        )}
      </div>
      <PhotoPicker label="รูปพัสดุ" hint="ถ่ายให้เห็นของในกล่อง หรือใบเสร็จขนส่ง ใช้เป็นหลักฐานถ้ามีปัญหา" value={photo} onChange={setPhoto} error={errors.photo} capture="environment" />
      {errors.form && (
        <p role="alert" className="tone-warn text-sm">
          {errors.form}
        </p>
      )}
      <button type="submit" className="btn-solid" disabled={busy}>
        {busy ? "กำลังยืนยัน…" : "ยืนยันส่งสินค้าแล้ว"}
      </button>
    </form>
  );
}

function ReceiveButton({ actor, order, thread, done }: { actor: Actor; order: SellerOrder; thread: Thread; done: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirming)
    return (
      <button type="button" className="btn-solid" onClick={() => setConfirming(true)}>
        ยืนยันรับสินค้า
      </button>
    );
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-page p-4">
      <p className="font-semibold">ได้รับของครบ และตรงประกาศแล้วใช่ไหม?</p>
      <p className="text-sm text-fg-muted">เมื่อยืนยัน ระบบปล่อยเงิน ฿{formatBaht(order.amount)} ให้ผู้ขาย และเปิดเคสไม่ได้แล้ว</p>
      {error && (
        <p role="alert" className="tone-warn text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-solid"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await orderAction(actor, order, { action: "confirm" });
            } catch (err) {
              setError((err as Error).message);
              setBusy(false);
              return;
            }
            await postReceived(thread.id, actor.id).catch(() => {}); // receipt is already confirmed either way
            setBusy(false);
            done();
          }}
        >
          {busy ? "กำลังยืนยัน…" : "ยืนยัน ได้รับของแล้ว"}
        </button>
        <button type="button" className="btn-outline" onClick={() => setConfirming(false)}>
          ยังก่อน
        </button>
      </div>
    </div>
  );
}

function SupportForm({ actor, thread, order, role }: { actor: Actor; thread: Thread; order: SellerOrder | null; role: "buyer" | "seller" }) {
  const [open, setOpen] = useState(false);
  const topics = SUPPORT_TOPICS[role];
  const [topic, setTopic] = useState<string>(topics[0]);
  const [detail, setDetail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sid = useId();
  if (sent)
    return (
      <p role="status" className="rounded-xl bg-page p-4 text-sm">
        ส่งเรื่อง <b>{sent}</b> ให้ทีมซัพพอร์ตแล้ว ทีมงานจะตอบภายใน 24 ชั่วโมง
      </p>
    );
  if (!open)
    return (
      <button type="button" className="btn-outline" onClick={() => setOpen(true)}>
        แจ้งทีมซัพพอร์ต
      </button>
    );
  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-xl bg-page p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (detail.trim().length < 10) return setError("เล่ารายละเอียดอย่างน้อย 10 ตัวอักษร");
        try {
          const t = reportSupport({
            threadId: thread.id,
            orderId: order?.id,
            listingTitle: thread.listingTitle,
            fromId: actor.id,
            fromName: actor.name,
            role,
            topic,
            detail: detail.trim().slice(0, 800),
          });
          setSent(t.ref);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <h3 className="type-h3">แจ้งทีมซัพพอร์ต</h3>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${sid}-t`} className="font-semibold">
          เรื่อง
        </label>
        <select id={`${sid}-t`} className="field" value={topic} onChange={(e) => setTopic(e.target.value)}>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${sid}-d`} className="font-semibold">
          รายละเอียด
        </label>
        <textarea
          id={`${sid}-d`}
          rows={4}
          className="field py-2"
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${sid}-e` : `${sid}-h`}
        />
        <p id={`${sid}-h`} className="text-sm text-fg-muted">
          ทีมงานเห็นแชตนี้ทั้งหมดเป็นหลักฐาน ไม่ต้องส่งซ้ำ
        </p>
        {error && (
          <p id={`${sid}-e`} className="tone-warn text-sm font-medium">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-solid">
          ส่งเรื่อง
        </button>
        <button type="button" className="btn-outline" onClick={() => setOpen(false)}>
          ยกเลิก
        </button>
      </div>
    </form>
  );
}

function ReviewForm({ actor, order, thread }: { actor: Actor; order: SellerOrder; thread: Thread }) {
  const { reviews } = useCommunity();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rid = useId();
  const mine = reviews.find((r) => r.orderId === order.id);
  if (mine)
    return (
      <p className="rounded-xl bg-page p-4 text-sm">
        คุณให้ {mine.rating} ดาวแล้ว · ขอบคุณที่รีวิว
      </p>
    );
  return (
    <form
      className="flex flex-col gap-4 rounded-xl bg-page p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
          await addReview({ sellerId: thread.sellerId, orderId: order.id, buyerId: actor.id, buyerName: actor.name, listingTitle: thread.listingTitle, rating, text });
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <StarInput label="ให้คะแนนผู้ขาย" value={rating} onChange={setRating} />
      <label htmlFor={rid} className="font-semibold">
        รีวิว (ไม่บังคับ)
      </label>
      <textarea id={rid} rows={3} className="field py-2" value={text} onChange={(e) => setText(e.target.value)} placeholder="ของตรงปกไหม ส่งไวไหม" />
      {error && (
        <p role="alert" className="tone-warn text-sm">
          {error}
        </p>
      )}
      <button type="submit" className="btn-solid" disabled={busy}>
        {busy ? "กำลังส่ง…" : "ส่งรีวิว"}
      </button>
    </form>
  );
}

// Paid → shipped → received, ticked off as the order moves.
function ShippingSteps({ status }: { status: SellerOrder["status"] }) {
  const reached = status === "released" ? 3 : status === "shipped" || status === "dispute" ? 2 : status === "held" ? 1 : 0;
  const steps = ["ชำระเงินแล้ว", "ผู้ขายส่งของ", "ผู้ซื้อได้รับของ"];
  return (
    <ol className="flex flex-col">
      {steps.map((label, i) => {
        const done = i < reached;
        const current = i === reached;
        return (
          <li key={label} className="flex gap-2 pb-2 last:pb-0">
            <span className="flex flex-col items-center">
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs ${
                  done ? "bg-inverse text-on-inverse" : current ? "border-2 border-fg" : "border border-line-strong"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              {i < steps.length - 1 && <span aria-hidden="true" className={`mt-1 h-4 w-px ${done ? "bg-fg" : "bg-line-strong"}`} />}
            </span>
            <span className={`text-sm ${done || current ? "font-semibold" : "text-fg-muted"}`}>
              {label}
              <span className="sr-only">{done ? " (เสร็จแล้ว)" : current ? " (ขั้นตอนปัจจุบัน)" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function OrderPanel({ actor, thread, order, reload }: { actor: Actor; thread: Thread; order: SellerOrder | null; reload: () => void }) {
  const role = actor.id === thread.sellerId ? "seller" : "buyer";
  const label = order ? ORDER_LABEL[order.status] : null;
  return (
    <section aria-labelledby="order-title" className="flex flex-col gap-4 rounded-2xl bg-surface p-6">
      <h2 id="order-title" className="type-h3">
        สถานะการส่งของ
      </h2>
      {order && label ? (
        <>
          <ShippingSteps status={order.status} />
          <p className={`tone-${label.tone} font-semibold`}>{label.text}</p>
          <p className="text-sm text-fg-muted">
            #{order.id.slice(0, 8).toUpperCase()} · ฿{formatBaht(order.amount)}
            {order.tracking_number && ` · เลขพัสดุ ${order.tracking_number}`}
          </p>
          {role === "seller" && order.status === "held" && <ShipForm actor={actor} order={order} thread={thread} done={reload} />}
          {role === "buyer" && order.status === "shipped" && <ReceiveButton actor={actor} order={order} thread={thread} done={reload} />}
          {role === "buyer" && order.status === "released" && <ReviewForm actor={actor} order={order} thread={thread} />}
        </>
      ) : role === "buyer" ? (
        <>
          <p className="text-sm text-fg-muted">ยังไม่ได้ซื้อ ถามผู้ขายได้เลย พอตกลงแล้วกดซื้อในหน้าสินค้า เงินจะถูกกักไว้จนคุณได้รับของ</p>
          <Link href={`/product/${thread.listingId}`} className="btn-solid">
            ไปหน้าสินค้า
          </Link>
        </>
      ) : (
        <p className="text-sm text-fg-muted">ผู้ซื้อยังไม่ได้ซื้อ เมื่อจ่ายแล้ว ปุ่มยืนยันส่งสินค้าจะขึ้นที่นี่</p>
      )}
      <SupportForm actor={actor} thread={thread} order={order} role={role} />
    </section>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function ChatThread() {
  const { id } = useParams<{ id: string }>();
  const { actor, ready } = useActor();
  const store = useCommunity();
  const { orders, reload } = useOrders(actor);
  const thread = store.threads.find((t) => t.id === id);
  const end = useRef<HTMLLIElement>(null);
  const count = thread?.messages.length ?? 0;

  useEffect(() => {
    if (actor && store.ready) markInboxSeen(actor.id, store.threads);
  }, [actor, store.ready, store.threads]);

  useEffect(() => {
    if (thread && actor) markRead(thread.id, actor.id);
    end.current?.scrollIntoView({ block: "nearest" });
  }, [thread, actor, count]);

  if (!ready || !store.ready) return <main className="page-width min-h-[60vh] pt-8" />;
  if (!actor)
    return (
      <main className="page-width flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="type-h1">เข้าสู่ระบบเพื่อดูแชต</h1>
        <Link href={`/login?next=/chat/${id}`} className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </main>
    );
  if (!thread || (thread.buyerId !== actor.id && thread.sellerId !== actor.id))
    return (
      <main className="page-width flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="type-h1">ไม่พบแชตนี้</h1>
        <p className="text-fg-muted">{actor.demo ? "แชตอาจอยู่ในเบราว์เซอร์อื่น (โหมดตัวอย่างเก็บแชตในเครื่อง)" : "แชตนี้อาจถูกลบ หรือคุณไม่ได้อยู่ในแชตนี้"}</p>
        <Link href="/chat" className="btn-solid">
          กลับไปที่แชต
        </Link>
      </main>
    );

  const selling = thread.sellerId === actor.id;
  const other = selling ? thread.buyerName : thread.sellerName;
  const order = orderForThread(orders, thread);

  return (
    <main className="page-width pt-6 pb-16">
      <div className="grid-12 items-stretch gap-y-6 lg:h-[calc(100vh-11rem)] lg:min-h-[560px]">
        {/* Left: profile, search, recent chats (phones get it on /chat) */}
        <aside className="hidden min-h-0 min-w-0 lg:col-span-3 lg:flex">
          <ChatSidebar actor={actor} threads={store.threads} active={thread} />
        </aside>

        {/* Middle: the conversation */}
        <section aria-label={`แชตกับ ${other}`} className="col-span-full flex min-h-[70vh] min-w-0 flex-col rounded-3xl border border-line bg-surface lg:col-span-6 lg:min-h-0">
          <header className="flex items-center gap-2 border-b border-line px-4 py-2">
            <Link href="/chat" aria-label="กลับไปรายการแชต" className="flex h-11 w-11 flex-none items-center justify-center rounded-full hover:bg-page lg:hidden">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </Link>
            <Avatar name={other} size={40} userId={selling ? thread.buyerId : thread.sellerId} />
            <div className="flex min-w-0 flex-1 flex-col">
              <h1 className="truncate font-semibold">{other}</h1>
              <p className="truncate text-xs text-fg-muted">
                {selling ? "ผู้ซื้อ" : "ผู้ขาย"} · {thread.listingTitle}
                {thread.sample && " · ตัวอย่าง"}
              </p>
            </div>
          </header>
          <ol role="log" aria-live="polite" aria-label="ข้อความ" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
            {thread.messages.length === 0 && (
              <li className="m-auto max-w-80 text-center text-fg-muted">
                ทักผู้{selling ? "ซื้อ" : "ขาย"}ได้เลย เช่น ถามสภาพของ วิธีส่ง หรือนัดรับ
              </li>
            )}
            {thread.messages.map((m) => (
              <Bubble key={m.id} m={m} me={actor.id} thread={thread} />
            ))}
            <li ref={end} aria-hidden="true" />
          </ol>
          <div className="px-4 pb-4">
            <Composer thread={thread} me={actor.id} />
          </div>
        </section>

        {/* Right: product photo, details, shipping status */}
        <aside className="col-span-full flex min-h-0 min-w-0 flex-col gap-4 lg:col-span-3 lg:overflow-y-auto">
          <Link href={`/product/${thread.listingId}`} className="group block overflow-hidden rounded-2xl border border-line bg-surface">
            {thread.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thread.photoUrl} alt={thread.listingTitle} className="aspect-[4/3] w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]" />
            ) : (
              <span className="flex aspect-[4/3] w-full items-center justify-center text-fg-muted">
                <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="14" rx="1" />
                  <circle cx="9" cy="10" r="2" />
                  <path d="M21 16l-5-5-8 8" />
                </svg>
              </span>
            )}
          </Link>
          <section aria-labelledby="item-title" className="flex flex-col gap-2 rounded-2xl border border-line p-4">
            <h2 id="item-title" className="text-sm font-semibold text-fg-muted">
              รายละเอียด
            </h2>
            <p className="font-semibold">{thread.listingTitle}</p>
            <p className="text-2xl font-bold tabular-nums">฿{formatBaht(thread.listingPrice)}</p>
            <Link href={`/product/${thread.listingId}`} className="inline-flex min-h-11 items-center self-start text-sm font-semibold underline underline-offset-2">
              ดูหน้าสินค้า
            </Link>
          </section>
          <OrderPanel actor={actor} thread={thread} order={order} reload={reload} />
        </aside>
      </div>
    </main>
  );
}
