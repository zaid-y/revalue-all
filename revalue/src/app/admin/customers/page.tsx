"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useStaff, useUser } from "@/lib/data";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";
import { NUMBER_FIELD, amountInput } from "@/lib/inputRules";

type Role = "admin" | "head" | null;
type Row = { id: string; email: string; name: string; verified: boolean; blocked: boolean; sales: number; role: Role; created: string };
type Audit = { created_at: string; actor_email: string | null; target_email?: string | null; action: string; detail: Record<string, unknown>; reason: string | null };
type Detail = {
  id: string;
  email: string;
  created: string;
  lastSignIn: string | null;
  profile: { display_name: string; university: string | null; verified: boolean; blocked: boolean; sales_count: number } | null;
  available: number;
  wallet: { ref: string; kind: string; status: string; coins: number; reason: string | null; created_at: string }[];
  listings: { active: number; sold: number; removed: number };
  audit: Audit[];
  role: Role;
};

const ROLE_LABEL: Record<string, string> = { head: "หัวหน้าแอดมิน", admin: "แอดมิน" };
const ACTION_LABEL: Record<string, string> = { coins: "ปรับคอยน์", profile: "แก้ข้อมูล", block: "บล็อก", unblock: "ปลดบล็อก", role: "เปลี่ยนบทบาท" };
const KIND_LABEL: Record<string, string> = { topup: "เติม", withdraw: "ถอน", adjust: "ปรับโดยทีมงาน", purchase: "ซื้อสินค้า" };
const when = (iso: string) => new Date(iso).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });

function Badges({ c }: { c: { verified: boolean; blocked: boolean; role: Role } }) {
  return (
    <span className="flex flex-wrap gap-2 text-xs font-semibold">
      {c.role && <span className="rounded-full bg-inverse px-2 py-1 text-on-inverse">{ROLE_LABEL[c.role]}</span>}
      {c.verified && <span className="tone-fair">ยืนยันตัวตนแล้ว</span>}
      {c.blocked && <span className="tone-warn">ถูกบล็อก</span>}
    </span>
  );
}

function auditText(a: Audit) {
  const d = a.detail ?? {};
  if (a.action === "coins") return `${Number(d.coins) > 0 ? "+" : ""}${d.coins} คอยน์`;
  if (a.action === "role") return `${ROLE_LABEL[String(d.before)] ?? "ลูกค้า"} → ${ROLE_LABEL[String(d.after)] ?? "ลูกค้า"}`;
  if (a.action === "profile") return Object.keys((d.after as object) ?? {}).join(", ");
  return "";
}

// One customer: four separate boxes, each saving one kind of change.
function CustomerPanel({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [coinReason, setCoinReason] = useState("");
  const [form, setForm] = useState({ display_name: "", university: "", verified: false, sales_count: "0" });
  const [blockReason, setBlockReason] = useState("");
  const [role, setRole] = useState<string>("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/customers/${id}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setMsg({ ok: false, text: data.error ?? "โหลดไม่สำเร็จ" });
    setD(data);
    setForm({
      display_name: data.profile?.display_name ?? "",
      university: data.profile?.university ?? "",
      verified: Boolean(data.profile?.verified),
      sales_count: String(data.profile?.sales_count ?? 0),
    });
    setRole(data.role ?? "");
  }, [id]);
  useEffect(() => {
    queueMicrotask(load);
  }, [load]);

  const act = async (body: Record<string, unknown>, done: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return false;
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/admin/customers/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: data.error ?? "ทำรายการไม่สำเร็จ" });
      return false;
    }
    setMsg({ ok: true, text: data.note ?? done });
    await load();
    onChanged();
    return true;
  };

  if (!d) return <p className="text-fg-muted">{msg?.text ?? "กำลังโหลด…"}</p>;
  const coins = (sign: 1 | -1) => {
    const n = Math.round(Number(amount)) * sign;
    act({ action: "coins", coins: n, reason: coinReason }, `${sign > 0 ? "เพิ่ม" : "หัก"} ${Math.abs(n)} คอยน์แล้ว`, `${sign > 0 ? "เพิ่ม" : "หัก"} ${Math.abs(n)} คอยน์ ให้ ${d.email}?`).then(
      (ok) => ok && (setAmount(""), setCoinReason("")),
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="type-h2 break-all">{d.profile?.display_name || d.email}</h2>
        <p className="break-all text-fg-muted">{d.email}</p>
        <p className="text-sm text-fg-muted">
          สมัคร {when(d.created)} · เข้าใช้ล่าสุด {d.lastSignIn ? when(d.lastSignIn) : "-"} · ประกาศขาย {d.listings.active} · ขายแล้ว {d.listings.sold}
        </p>
        <Badges c={{ verified: Boolean(d.profile?.verified), blocked: Boolean(d.profile?.blocked), role: d.role }} />
      </div>
      {msg && (
        <p role="status" className={`rounded-xl p-3 ${msg.ok ? "bg-surface tone-fair" : "bg-surface tone-warn"}`}>
          {msg.text}
        </p>
      )}

      <section aria-labelledby="coins" className="flex flex-col gap-3 rounded-2xl border border-line p-5">
        <h3 id="coins" className="type-h3">
          1. คอยน์ <span className="text-fg-muted">· ใช้ได้ตอนนี้ {d.available.toLocaleString("th-TH")} คอยน์</span>
        </h3>
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">จำนวน</span>
            <input {...NUMBER_FIELD} value={amount} onChange={(e) => setAmount(amountInput(e.target.value))} className="field w-36" />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-semibold">เหตุผล (จำเป็น)</span>
            <input value={coinReason} onChange={(e) => setCoinReason(e.target.value)} placeholder="เช่น ชดเชยออเดอร์มีปัญหา" className="field" />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !(Number(amount) > 0)} onClick={() => coins(1)} className="btn-solid min-h-11 px-4 disabled:opacity-40">
            เพิ่มคอยน์
          </button>
          <button type="button" disabled={busy || !(Number(amount) > 0)} onClick={() => coins(-1)} className="btn-outline min-h-11 px-4 disabled:opacity-40">
            หักคอยน์
          </button>
        </div>
        {d.wallet.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm text-fg-muted">รายการคอยน์ล่าสุด</summary>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {d.wallet.map((w) => (
                <li key={w.ref}>
                  {when(w.created_at)} · {KIND_LABEL[w.kind] ?? w.kind} {w.coins} ({w.status}) {w.reason ? `· ${w.reason}` : ""}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <form
        aria-labelledby="profile"
        className="flex flex-col gap-3 rounded-2xl border border-line p-5"
        onSubmit={(e) => {
          e.preventDefault();
          act({ action: "profile", profile: { ...form, sales_count: Number(form.sales_count) } }, "บันทึกข้อมูลแล้ว");
        }}
      >
        <h3 id="profile" className="type-h3">
          2. ข้อมูลลูกค้า
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">ชื่อที่แสดง</span>
            <input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} className="field" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">มหาวิทยาลัย</span>
            <input value={form.university} onChange={(e) => setForm({ ...form, university: e.target.value })} className="field" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">ขายสำเร็จ (ครั้ง)</span>
            <input {...NUMBER_FIELD} value={form.sales_count} onChange={(e) => setForm({ ...form, sales_count: amountInput(e.target.value) })} className="field" />
          </label>
          <label className="flex min-h-12 items-center gap-3 self-end">
            <input type="checkbox" checked={form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked })} className="h-5 w-5" />
            <span className="font-semibold">ยืนยันตัวตนแล้ว</span>
          </label>
        </div>
        <button type="submit" disabled={busy} className="btn-outline min-h-11 self-start px-4">
          บันทึกข้อมูล
        </button>
      </form>

      <section aria-labelledby="block" className="flex flex-col gap-3 rounded-2xl border border-line p-5">
        <h3 id="block" className="type-h3">
          3. บล็อกบัญชี <span className="text-fg-muted">· ตอนนี้{d.profile?.blocked ? "ถูกบล็อก" : "ใช้งานได้ปกติ"}</span>
        </h3>
        <p className="text-sm text-fg-muted">บล็อกแล้วเข้าสู่ระบบไม่ได้ และประกาศที่ขายอยู่จะถูกซ่อน ปลดบล็อกแล้วประกาศกลับมาเหมือนเดิม</p>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">เหตุผล (จำเป็น)</span>
          <input value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="เช่น หลอกให้โอนเงินนอกระบบ" className="field" />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            act(
              { action: "block", blocked: !d.profile?.blocked, reason: blockReason },
              d.profile?.blocked ? "ปลดบล็อกแล้ว" : "บล็อกแล้ว",
              d.profile?.blocked ? `ปลดบล็อก ${d.email}?` : `บล็อก ${d.email}? เขาจะเข้าสู่ระบบไม่ได้`,
            ).then((ok) => ok && setBlockReason(""))
          }
          className={`${d.profile?.blocked ? "btn-outline" : "btn-solid"} min-h-11 self-start px-4`}
        >
          {d.profile?.blocked ? "ปลดบล็อก" : "บล็อกบัญชีนี้"}
        </button>
      </section>

      <section aria-labelledby="role" className="flex flex-col gap-3 rounded-2xl border border-line p-5">
        <h3 id="role" className="type-h3">
          4. บทบาททีมงาน
        </h3>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">บทบาท</span>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="field w-56">
              <option value="">ลูกค้า (ไม่ใช่ทีมงาน)</option>
              <option value="admin">แอดมิน</option>
              <option value="head">หัวหน้าแอดมิน</option>
            </select>
          </label>
          <button
            type="button"
            disabled={busy || role === (d.role ?? "")}
            onClick={() => act({ action: "role", role: role || null }, "เปลี่ยนบทบาทแล้ว", `เปลี่ยน ${d.email} เป็น ${ROLE_LABEL[role] ?? "ลูกค้า"}?`)}
            className="btn-outline min-h-12 px-4 disabled:opacity-40"
          >
            บันทึกบทบาท
          </button>
        </div>
        <p className="text-sm text-fg-muted">แอดมินจัดการงานในหน้าผู้ดูแลได้ หัวหน้าแอดมินแก้ข้อมูลลูกค้าและทีมงานในหน้านี้ได้ด้วย</p>
      </section>

      {d.audit.length > 0 && (
        <section aria-labelledby="history" className="flex flex-col gap-2">
          <h3 id="history" className="type-h3">
            ประวัติการแก้ไขบัญชีนี้
          </h3>
          <ul className="flex flex-col gap-1 text-sm">
            {d.audit.map((a, i) => (
              <li key={i}>
                {when(a.created_at)} · {a.actor_email} · {ACTION_LABEL[a.action] ?? a.action} {auditText(a)} {a.reason ? `· ${a.reason}` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// Head admin: find a customer and change their coins, profile, block or staff role without opening Supabase.
export default function AdminCustomersPage() {
  const { user, ready } = useUser();
  const staff = useStaff();
  const [q, setQ] = useState("");
  const [list, setList] = useState<{ customers: Row[]; audit: Audit[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const load = useCallback(
    async (query = "") => {
      if (!user) return;
      const res = await fetch(`/api/admin/customers?q=${encodeURIComponent(query)}`);
      const d = await res.json().catch(() => ({}));
      if (res.ok) setList(d);
      else setError(d.error ?? "โหลดไม่สำเร็จ");
    },
    [user],
  );
  useEffect(() => {
    if (staff.head) queueMicrotask(() => load());
  }, [load, staff.head]);

  let body: React.ReactNode;
  if (!ready || !staff.ready) body = <div className="min-h-40" />;
  else if (!user)
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบด้วยบัญชีหัวหน้าแอดมิน</p>
        <Link href="/login?next=/admin/customers" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  else if (!staff.head) body = <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">หน้านี้สำหรับหัวหน้าแอดมินเท่านั้น</p>;
  else if (error)
    body = (
      <p role="alert" className="tone-warn">
        {error}
      </p>
    );
  else
    body = (
      <div className="grid-12 items-start gap-y-8">
        <div className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-5">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              load(q);
            }}
            className="flex gap-2"
          >
            <label htmlFor="cq" className="sr-only">
              ค้นหาลูกค้า
            </label>
            <input id="cq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นด้วยอีเมลหรือชื่อ" className="field min-w-0 flex-1" />
            <button type="submit" className="btn-solid min-h-12 px-5">
              ค้นหา
            </button>
          </form>
          {!list ? (
            <p className="text-fg-muted">กำลังโหลด…</p>
          ) : list.customers.length === 0 ? (
            <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ไม่พบลูกค้า</p>
          ) : (
            <>
              <p className="text-sm text-fg-muted">
                แสดง {list.customers.length} จาก {list.total} บัญชี
              </p>
              <ul className="flex flex-col gap-2">
                {list.customers.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setPicked(c.id)}
                      aria-pressed={picked === c.id}
                      className={`flex w-full flex-col items-start gap-1 rounded-2xl border p-4 text-left ${picked === c.id ? "border-fg bg-surface" : "border-line hover:bg-surface"}`}
                    >
                      <b className="break-all">{c.name || "(ไม่มีชื่อ)"}</b>
                      <span className="break-all text-sm text-fg-muted">{c.email}</span>
                      <Badges c={c} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="col-span-full min-w-0 lg:col-span-7">
          {picked ? (
            <CustomerPanel key={picked} id={picked} onChanged={() => load(q)} />
          ) : (
            <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">เลือกลูกค้าทางซ้ายเพื่อดูและแก้ไข</p>
          )}
        </div>
        {list && list.audit.length > 0 && (
          <section aria-labelledby="all-history" className="col-span-full flex flex-col gap-2">
            <h2 id="all-history" className="type-h2">
              ประวัติการแก้ไขล่าสุด
            </h2>
            <ul className="flex flex-col gap-1 text-sm">
              {list.audit.map((a, i) => (
                <li key={i}>
                  {when(a.created_at)} · {a.actor_email} · {ACTION_LABEL[a.action] ?? a.action} {a.target_email} {auditText(a)} {a.reason ? `· ${a.reason}` : ""}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <Breadcrumb items={[{ label: "ผู้ดูแล", href: "/admin" }, { label: "ลูกค้า" }]} />
        <h1 className="type-h1">ลูกค้า</h1>
        <AdminNav current="/admin/customers" />
      </div>
      {body}
    </main>
  );
}
