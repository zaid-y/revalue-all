"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";
import { useUser } from "@/lib/data";
import { CATEGORIES, formatBaht } from "@/lib/listings";

type Status = "active" | "reserved" | "sold" | "removed";
type Listing = {
  id: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  price: number;
  status: Status;
  created_at: string;
  photoUrl: string | null;
  sellerName: string;
};

const STATUS: Record<Status, { label: string; tone: string }> = {
  active: { label: "กำลังขาย", tone: "fair" },
  reserved: { label: "มีคนกำลังซื้อ", tone: "high" },
  sold: { label: "ขายแล้ว", tone: "neutral" },
  removed: { label: "ซ่อนแล้ว", tone: "warn" },
};
const CONDITIONS = ["ดีมาก", "ดี", "พอใช้"];

async function save(id: string, fields: Partial<Listing>) {
  const res = await fetch(`/api/admin/listings/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "บันทึกไม่สำเร็จ");
  return data.listing as Partial<Listing>;
}

function Row({ l, onSaved }: { l: Listing; onSaved: (updated: Listing) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(l);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = l.status === "reserved" || l.status === "sold";

  const run = async (fields: Partial<Listing>) => {
    setBusy(true);
    setError(null);
    try {
      onSaved({ ...l, ...(await save(l.id, fields)) });
      setEditing(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-4 border-b border-line py-5 last:border-b-0">
      <div className="flex flex-wrap items-start gap-4">
        {l.photoUrl ? (
          <img src={l.photoUrl} alt="" className="h-20 w-20 flex-none rounded-xl object-cover" />
        ) : (
          <div className="h-20 w-20 flex-none rounded-xl bg-surface" aria-hidden="true" />
        )}
        <div className="flex min-w-0 flex-[1_1_220px] flex-col">
          <span className="font-semibold break-words">{l.title}</span>
          <span className="text-sm text-fg-muted">
            ฿{formatBaht(l.price)} · {l.category} · สภาพ{l.condition}
          </span>
          <span className="text-sm text-fg-muted">
            ผู้ขาย {l.sellerName} · ลงเมื่อ {new Date(l.created_at).toLocaleDateString("th-TH", { dateStyle: "medium" })}
          </span>
        </div>
        <span className={`tone-${STATUS[l.status].tone} text-sm font-semibold`}>{STATUS[l.status].label}</span>
      </div>

      {error && <p className="tone-warn rounded-lg bg-surface px-4 py-3 text-sm">{error}</p>}

      {editing ? (
        <form
          className="grid gap-3 rounded-xl bg-surface p-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            run({ title: draft.title, price: draft.price, category: draft.category, condition: draft.condition, description: draft.description });
          }}
        >
          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            ชื่อประกาศ
            <input className="field" value={draft.title} maxLength={120} required onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            ราคา (บาท)
            <input
              className="field"
              type="number"
              min={20}
              max={200000}
              step={1}
              required
              value={draft.price}
              onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            สภาพ
            <select className="field" value={draft.condition} onChange={(e) => setDraft({ ...draft, condition: e.target.value })}>
              {CONDITIONS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            หมวดหมู่
            <select className="field" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            คำอธิบาย
            <textarea className="field min-h-24" value={draft.description} maxLength={2000} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </label>
          <div className="flex flex-wrap gap-2.5 sm:col-span-2">
            <button type="submit" className="btn-solid" disabled={busy}>
              {busy ? "กำลังบันทึก…" : "บันทึก"}
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => setEditing(false)}>
              ยกเลิก
            </button>
          </div>
        </form>
      ) : locked ? (
        <p className="text-sm text-fg-muted">ประกาศนี้มีคำสั่งซื้ออยู่ จึงแก้ไขหรือซ่อนไม่ได้ จัดการผ่านคำสั่งซื้อแทน</p>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            className="btn-outline min-h-10 px-4 text-sm"
            onClick={() => {
              setDraft(l);
              setEditing(true);
            }}
          >
            แก้ไข
          </button>
          {l.status === "active" ? (
            <button type="button" className="btn-outline min-h-10 px-4 text-sm" disabled={busy} onClick={() => run({ status: "removed" })}>
              ซ่อนจากตลาด
            </button>
          ) : (
            <button type="button" className="btn-solid min-h-10 px-4 text-sm" disabled={busy} onClick={() => run({ status: "active" })}>
              เปิดขายอีกครั้ง
            </button>
          )}
          {l.status === "active" && (
            <Link href={`/product/${l.id}`} className="btn-outline min-h-10 px-4 text-sm">
              ดูประกาศ
            </Link>
          )}
        </div>
      )}
    </li>
  );
}

export default function AdminProductsPage() {
  const { user, ready } = useUser();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | "all">("all");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/admin/listings");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error ?? "โหลดประกาศไม่สำเร็จ");
    else setListings(data.listings);
  }, [user]);

  useEffect(() => {
    queueMicrotask(load);
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: listings?.length ?? 0 };
    for (const l of listings ?? []) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [listings]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (listings ?? []).filter(
      (l) =>
        (status === "all" || l.status === status) &&
        (!category || l.category === category) &&
        (!q || l.title.toLowerCase().includes(q) || l.sellerName.toLowerCase().includes(q)),
    );
  }, [listings, status, category, query]);

  let body: React.ReactNode;
  if (ready && !user) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line p-10 text-center">
        <p className="text-lg font-semibold">เข้าสู่ระบบด้วยบัญชีผู้ดูแล</p>
        <Link href="/login?next=/admin/products" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else if (error) {
    body = <div className="rounded-2xl border border-line p-8 text-center text-fg-muted">{error}</div>;
  } else if (listings === null) {
    body = <div className="min-h-40" />;
  } else {
    body = (
      <>
        <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามสถานะ">
          {(["all", "active", "reserved", "sold", "removed"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              className={`${status === s ? "btn-solid" : "btn-outline"} min-h-10 px-4 text-sm`}
              onClick={() => setStatus(s)}
            >
              {s === "all" ? "ทั้งหมด" : STATUS[s].label} ({counts[s] ?? 0})
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-0 flex-[2_1_240px] flex-col gap-1 text-sm font-medium">
            ค้นหาชื่อสินค้าหรือผู้ขาย
            <input className="field" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label className="flex min-w-0 flex-[1_1_200px] flex-col gap-1 text-sm font-medium">
            หมวดหมู่
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">ทุกหมวด</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm text-fg-muted" aria-live="polite">
          แสดง {shown.length} จาก {listings.length} ประกาศ
        </p>
        {shown.length ? (
          <ul className="rounded-2xl border border-line px-5">
            {shown.map((l) => (
              <Row key={l.id} l={l} onSaved={(u) => setListings((all) => all!.map((x) => (x.id === u.id ? u : x)))} />
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-line p-10 text-center text-fg-muted">ไม่พบประกาศที่ตรงกับตัวกรอง</div>
        )}
      </>
    );
  }

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "ผู้ดูแล" }, { label: "สินค้าทั้งหมด" }]} />
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">สินค้าทั้งหมด</h1>
        <AdminNav current="/admin/products" />
      </div>
      <div className="flex min-w-0 flex-col gap-4">{body}</div>
    </main>
  );
}
