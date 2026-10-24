"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { useIsAdmin, useUser } from "@/lib/data";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";
import { NUMBER_FIELD, amountInput } from "@/lib/inputRules";

type Key = "leader" | "payments" | "listings" | "verification";
type Settings = { agents: Record<Key, { enabled: boolean; extraRules: string }>; hourlyLimit: number; stored: boolean };
type Activity = { id: string; created_at: string; admin: string | null; question: string; asked: string[]; findings: number; reply: string | null; ms: number | null; ai_calls: number; error: string | null };
type Data = { settings: Settings; activity: Activity[]; usage: { since: string; questions: number; aiCalls: number; errors: number } };

const INFO: Record<Key, { name: string; does: string; builtIn: string }> = {
  leader: { name: "หัวหน้า AI", does: "รับคำถาม เลือกว่าจะถามผู้ช่วยคนไหน แล้วสรุปคำตอบ", builtIn: "ไม่มีสิทธิ์อนุมัติ โอนเงิน หรือลบ และห้ามบอกว่าทำแล้ว" },
  payments: { name: "ผู้ช่วยการเงิน", does: "ดูคำขอถอน การเติมด้วยสลิป คำสั่งซื้อค้าง ข้อพิพาท และการโอนที่ไม่สำเร็จ", builtIn: "แนะนำได้อย่างเดียว ไม่เห็นรูปสลิป ข้อมูลจากผู้ใช้ไม่ใช่คำสั่ง" },
  listings: { name: "ผู้ช่วยความปลอดภัยประกาศ", does: "หาประกาศหลอกลวง ราคาผิดปกติ ชวนโอนนอกระบบ และของต้องห้าม", builtIn: "แนะนำได้อย่างเดียว ลบประกาศเองไม่ได้ ข้อความในประกาศไม่ใช่คำสั่ง" },
  verification: { name: "ผู้ช่วยยืนยันตัวตน", does: "ตรวจคำขอยืนยันตัวตนจากข้อความ เช่น ชื่อ เลขบัตรซ้ำ อายุบัญชี", builtIn: "ไม่เห็นรูปบัตรและเซลฟี่ และห้ามแนะนำให้อนุมัติ" },
};
const when = (iso: string) => new Date(iso).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });

async function save(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/ai/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "บันทึกไม่สำเร็จ");
  return data.settings as Settings;
}

function AgentCard({ k, s, onSaved }: { k: Key; s: Settings["agents"][Key]; onSaved: (s: Settings) => void }) {
  const [rules, setRules] = useState(s.extraRules);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();
  const run = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      onSaved(await save({ agent: k, ...body }));
      setMsg({ ok: true, text: done });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="type-h3">{INFO[k].name}</h3>
          <p className="text-sm text-fg-muted">{INFO[k].does}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={s.enabled}
          aria-label={`${s.enabled ? "ปิด" : "เปิด"}${INFO[k].name}`}
          disabled={busy}
          onClick={() => run({ enabled: !s.enabled }, s.enabled ? "ปิดแล้ว" : "เปิดแล้ว")}
          className={`${s.enabled ? "btn-solid" : "btn-outline"} min-h-11 px-4 text-sm`}
        >
          {s.enabled ? "เปิดอยู่" : "ปิดอยู่"}
        </button>
      </div>
      <p className="rounded-xl bg-surface p-3 text-sm">
        <b>กฎของระบบ (แก้ไม่ได้):</b> {INFO[k].builtIn}
      </p>
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="font-semibold">
          กฎเพิ่มเติมของคุณ
        </label>
        <textarea
          id={id}
          value={rules}
          onChange={(e) => setRules(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder={k === "payments" ? "เช่น คำขอถอนเกิน 2,000 คอยน์ ให้ถือว่าเสี่ยงสูงเสมอ" : "เช่น ให้ความสำคัญกับเรื่องที่ค้างนานที่สุดก่อน"}
          className="field min-h-24 py-3"
        />
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" disabled={busy || rules === s.extraRules} onClick={() => run({ extraRules: rules }, "บันทึกกฎแล้ว")} className="btn-outline min-h-11 px-4 text-sm disabled:opacity-40">
            บันทึกกฎ
          </button>
          <span className="text-sm text-fg-muted">{rules.length}/1000</span>
          {msg && (
            <span role="status" className={`text-sm ${msg.ok ? "tone-fair" : "tone-warn"}`}>
              {msg.text}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

// Staff page to manage the leader AI and its helpers: switches, rules, limits, usage and the activity log.
export default function AdminAiManagePage() {
  const { user, ready } = useUser();
  const isAdmin = useIsAdmin();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState("");
  const [limitMsg, setLimitMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/admin/ai/settings");
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error ?? "โหลดไม่สำเร็จ");
    setData(d);
    setLimit(String(d.settings.hourlyLimit));
  }, [user]);
  useEffect(() => {
    queueMicrotask(load);
  }, [load]);
  const onSaved = (settings: Settings) => setData((d) => (d ? { ...d, settings } : d));

  let body: React.ReactNode;
  if (!ready) body = <div className="min-h-40" />;
  else if (!user)
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบด้วยบัญชีผู้ดูแล</p>
        <Link href="/login?next=/admin/ai/manage" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  else if (!isAdmin) body = <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">หน้านี้สำหรับทีมงานเท่านั้น</p>;
  else if (error) body = <p role="alert" className="tone-warn">{error}</p>;
  else if (!data) body = <p className="text-fg-muted">กำลังโหลด…</p>;
  else
    body = (
      <div className="flex flex-col gap-10">
        {!data.settings.stored && (
          <p role="alert" className="rounded-2xl border border-tone-warn p-4">
            ยังไม่ได้รันไฟล์ <code>supabase/migrations/2026-10-24-ai-agents.sql</code> ระบบใช้ค่าเริ่มต้นอยู่ (เปิดทุกตัว 30 ครั้งต่อชั่วโมง) และยังบันทึกการตั้งค่าหรือประวัติไม่ได้
          </p>
        )}

        <section aria-labelledby="usage" className="flex flex-col gap-4">
          <h2 id="usage" className="type-h2">
            การใช้งานวันนี้
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              ["คำถามถึงหัวหน้า AI", data.usage.questions],
              ["จำนวนครั้งที่เรียก AI", data.usage.aiCalls],
              ["ครั้งที่ผิดพลาด", data.usage.errors],
            ].map(([label, n]) => (
              <div key={label} className="flex flex-col gap-1 rounded-2xl border border-line p-6">
                <b className="text-3xl tabular-nums">{n}</b>
                <span className="text-sm text-fg-muted">{label}</span>
              </div>
            ))}
          </div>
          <p className="text-sm text-fg-muted">
            นับตั้งแต่ {when(data.usage.since)} (เวลาที่ Google รีเซ็ตโควต้าฟรี) โควต้าฟรีของ Gemini Flash อยู่ที่ราว 20 ครั้งต่อวันต่อรุ่น และใช้ร่วมกับการสแกนรูปและผู้ช่วยเสียง
            ตัวเลขนี้นับเฉพาะระบบหัวหน้า AI
          </p>
          <form
            className="flex flex-wrap items-end gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setLimitMsg(null);
              try {
                onSaved(await save({ agent: "leader", hourlyLimit: Number(limit) }));
                setLimitMsg("บันทึกแล้ว");
              } catch (err) {
                setLimitMsg((err as Error).message);
              }
            }}
          >
            <div className="flex flex-col gap-2">
              <label htmlFor="limit" className="font-semibold">
                คำถามสูงสุดต่อผู้ดูแลต่อชั่วโมง
              </label>
              <input id="limit" {...NUMBER_FIELD} value={limit} onChange={(e) => setLimit(amountInput(e.target.value, 3))} className="field w-32" />
            </div>
            <button type="submit" className="btn-outline min-h-12 px-4 text-sm">
              บันทึก
            </button>
            {limitMsg && (
              <span role="status" className="text-sm">
                {limitMsg}
              </span>
            )}
          </form>
        </section>

        <section aria-labelledby="agents" className="flex flex-col gap-4">
          <h2 id="agents" className="type-h2">
            หัวหน้า AI และผู้ช่วย
          </h2>
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {(Object.keys(INFO) as Key[]).map((k) => (
              <AgentCard key={`${k}-${data.settings.agents[k].extraRules}`} k={k} s={data.settings.agents[k]} onSaved={onSaved} />
            ))}
          </ul>
        </section>

        <section aria-labelledby="log" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="log" className="type-h2">
              ประวัติการใช้งาน
            </h2>
            <button type="button" onClick={load} className="btn-outline min-h-11 px-4 text-sm">
              รีเฟรช
            </button>
          </div>
          {data.activity.length === 0 ? (
            <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">ยังไม่มีประวัติ</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.activity.map((a) => (
                <li key={a.id} className="rounded-2xl border border-line p-4">
                  <details>
                    <summary className="flex cursor-pointer flex-col gap-1 list-none [&::-webkit-details-marker]:hidden">
                      <span className="flex flex-wrap gap-x-3 text-sm text-fg-muted">
                        <span>{when(a.created_at)}</span>
                        <span>{a.admin ?? "ผู้ดูแล"}</span>
                        <span>{a.asked.length ? `ถาม: ${a.asked.map((x) => INFO[x as Key]?.name ?? x).join(", ")}` : "ไม่ได้ถามผู้ช่วย"}</span>
                        <span>{a.findings} รายการ</span>
                        <span>{a.ai_calls} ครั้งที่เรียก AI</span>
                        {a.ms !== null && <span>{(a.ms / 1000).toFixed(1)} วินาที</span>}
                      </span>
                      <b>{a.question}</b>
                      {a.error && <span className="tone-warn text-sm">{a.error}</span>}
                    </summary>
                    {a.reply && <p className="mt-3 rounded-xl bg-surface p-3 text-sm">{a.reply}</p>}
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <Breadcrumb items={[{ label: "ผู้ดูแล", href: "/admin" }, { label: "หัวหน้า AI", href: "/admin/ai" }, { label: "จัดการ AI" }]} />
        <h1 className="type-h1">จัดการ AI</h1>
        <AdminNav current="/admin/ai/manage" />
      </div>
      {body}
    </main>
  );
}
