"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useIsAdmin, useUser } from "@/lib/data";
import { useVoiceInput } from "@/lib/useVoiceInput";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";

type Finding = {
  ref: string;
  title: string;
  risk: "high" | "medium" | "low";
  advice: "approve" | "reject" | "check" | "fix";
  reason: string;
  agent: "payments" | "listings" | "verification";
  href: string | null;
};
type Msg = { role: "user" | "assistant"; content: string; findings?: Finding[] };

const AGENT = { payments: "การเงิน", listings: "ประกาศ", verification: "ยืนยันตัวตน" };
const RISK = { high: { label: "เสี่ยงสูง", tone: "warn" }, medium: { label: "ควรดู", tone: "high" }, low: { label: "ต่ำ", tone: "neutral" } };
const ADVICE = { approve: "แนะนำ: อนุมัติได้", reject: "แนะนำ: ปฏิเสธ", check: "แนะนำ: ตรวจเพิ่ม", fix: "แนะนำ: แก้ที่ค้าง" };
const PAGE = { "/admin/wallet": "ไปหน้าเติม-ถอนคอยน์", "/admin/disputes": "ไปหน้าเคสข้อพิพาท", "/admin/products": "ไปหน้าสินค้า", "/admin/verify": "ไปหน้ายืนยันตัวตน" } as Record<string, string>;
const STARTERS = ["วันนี้มีอะไรค้างบ้าง", "มีคำขอถอนคอยน์ที่น่าสงสัยไหม", "มีประกาศหลอกลวงไหม", "คำขอยืนยันตัวตนไหนควรดูก่อน"];

function FindingCard({ f }: { f: Finding }) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`font-semibold tone-${RISK[f.risk].tone}`}>{RISK[f.risk].label}</span>
        <span className="text-fg-muted">· ผู้ช่วย{AGENT[f.agent]}</span>
      </div>
      <b>{f.title}</b>
      <p className="text-sm">{f.reason}</p>
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-sm font-medium">{ADVICE[f.advice]}</span>
        {f.href && (
          <Link href={f.href} className="btn-outline min-h-10 px-4 text-sm">
            {PAGE[f.href] ?? "ไปดำเนินการ"}
          </Link>
        )}
      </div>
    </li>
  );
}

// Staff chat with the leader AI, which asks its payments, listings and verification helpers.
export default function AdminAiPage() {
  const { user, ready } = useUser();
  const isAdmin = useIsAdmin();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy]);

  const ask = async (q: string) => {
    const content = q.trim();
    if (!content || busy) return;
    const history = [...msgs, { role: "user" as const, content }];
    setMsgs(history);
    setText("");
    setBusy(true);
    let reply: Msg = { role: "assistant", content: "หัวหน้า AI ตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้ง" };
    try {
      const res = await fetch("/api/admin/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })) }),
      });
      const data = await res.json().catch(() => ({}));
      reply = res.ok ? { role: "assistant", content: data.reply, findings: data.findings } : { role: "assistant", content: data.error ?? reply.content };
    } catch {}
    setMsgs([...history, reply]);
    setBusy(false);
  };
  const voice = useVoiceInput(ask);

  let body: React.ReactNode;
  if (!ready) body = <div className="min-h-40" />;
  else if (!user)
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบด้วยบัญชีผู้ดูแล</p>
        <Link href="/login?next=/admin/ai" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  else if (!isAdmin) body = <p className="rounded-2xl border border-line px-6 py-12 text-center text-fg-muted">หน้านี้สำหรับทีมงานเท่านั้น</p>;
  else
    body = (
      <div className="flex flex-col gap-6">
        <p className="rounded-2xl bg-surface p-4 text-sm">
          หัวหน้า AI จะถามผู้ช่วย 3 คน (การเงิน ประกาศ ยืนยันตัวตน) แล้วสรุปให้ ทุกคนแค่<b>ตรวจและแนะนำ</b> ไม่มีใครอนุมัติหรือโอนเงินเอง
          คุณกดปุ่มในแต่ละรายการเพื่อไปดำเนินการที่หน้าเดิม ผู้ช่วยไม่เห็นรูปบัตรและสลิป ต้องดูรูปเองเสมอ
        </p>
        <div className="flex flex-col gap-4" aria-live="polite">
          {msgs.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="btn-outline min-h-11 px-4 text-sm">
                  {s}
                </button>
              ))}
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={m.role === "user" ? "self-end" : ""}>
              <p className={`inline-block max-w-prose rounded-2xl px-4 py-3 ${m.role === "user" ? "bg-inverse text-on-inverse" : "bg-surface"}`}>{m.content}</p>
              {m.findings && m.findings.length > 0 && (
                <ul className="mt-3 flex flex-col gap-3">
                  {m.findings.map((f) => (
                    <FindingCard key={`${f.agent}-${f.ref}`} f={f} />
                  ))}
                </ul>
              )}
            </div>
          ))}
          {busy && <p className="text-fg-muted">หัวหน้า AI กำลังถามผู้ช่วย…</p>}
          <div ref={end} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(text);
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="leader-text" className="sr-only">
            ถามหัวหน้า AI
          </label>
          <input id="leader-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={voice.listening ? "กำลังฟัง…" : "ถามหัวหน้า AI เช่น วันนี้มีอะไรค้าง"} className="field min-w-0 flex-1" />
          <button type="button" onClick={voice.toggle} aria-label={voice.listening ? "หยุดฟัง" : "พูด"} aria-pressed={voice.listening} className="btn-outline min-h-12 px-4">
            ไมค์
          </button>
          <button type="submit" disabled={busy || !text.trim()} className="btn-solid min-h-12 px-6 disabled:opacity-40">
            ถาม
          </button>
        </form>
      </div>
    );

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <Breadcrumb items={[{ label: "ผู้ดูแล", href: "/admin" }, { label: "หัวหน้า AI" }]} />
        <h1 className="type-h1">หัวหน้า AI</h1>
        <AdminNav current="/admin/ai" />
      </div>
      {body}
    </main>
  );
}
