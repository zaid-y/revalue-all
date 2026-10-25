"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useUser } from "@/lib/data";
import { setChatSound, setLang, setReduce3D, setThemeChoice, useChatSound, useLang, useReduce3D, useThemeChoice, type Lang, type ThemeChoice } from "@/lib/prefs";
import { getSupabase } from "@/lib/supabase/client";
import { BANKS, bankName } from "@/lib/walletRules";
import { useVerified } from "@/lib/community";
import { namesMatch } from "@/lib/sellerRules";
import { resetTours } from "@/lib/tours";
import Breadcrumb from "@/components/Breadcrumb";
import { nameInput, onlyDigits } from "@/lib/inputRules";

type Status = { tone: "ok" | "error"; text: string } | null;

// Each settings group on the 12-column grid: title and note on the left (4 columns),
// the fields on the right (8 columns). Stacked on phones.
function Section({
  id,
  title,
  description,
  tone,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  tone?: "warn";
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid-12 border-t border-line pt-8">
      <div className="col-span-full flex flex-col gap-1 lg:col-span-4">
        <h2 id={id} className={`type-h3 ${tone === "warn" ? "tone-warn" : ""}`}>
          {title}
        </h2>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
      </div>
      <div className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-8">{children}</div>
    </section>
  );
}

// The first-visit guides (components/PageTour.tsx) can be shown again from here.
function TourResetField() {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <span>
        <b className="font-semibold">วิธีใช้งาน</b>
        <br />
        <span aria-live="polite" className="text-sm text-fg-muted">
          {done ? "เปิดหน้าใดก็ได้ คำแนะนำจะขึ้นอีกครั้ง" : "คำแนะนำที่ขึ้นตอนเปิดหน้าครั้งแรก"}
        </span>
      </span>
      <button
        type="button"
        className="btn-outline min-h-11 px-4 text-sm"
        onClick={() => {
          resetTours();
          setDone(true);
        }}
      >
        ดูคำแนะนำอีกครั้ง
      </button>
    </div>
  );
}

function StatusLine({ status }: { status: Status }) {
  return (
    <p aria-live="polite" className={`min-h-5 text-sm font-medium ${status?.tone === "error" ? "tone-warn" : "tone-fair"}`}>
      {status?.text}
    </p>
  );
}

function ProfileSection({ userId }: { userId: string }) {
  const supabase = getSupabase()!;
  const [name, setName] = useState("");
  const [university, setUniversity] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    supabase
      .from("profiles")
      .select("display_name, university")
      .eq("id", userId)
      .single()
      .then(({ data }) => {
        setName(data?.display_name ?? "");
        setUniversity(data?.university ?? "");
        setLoaded(true);
      });
  }, [supabase, userId]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const display_name = name.trim();
    if (display_name.length < 2 || display_name.length > 40) {
      setStatus({ tone: "error", text: "ชื่อที่แสดงต้องยาว 2–40 ตัวอักษร" });
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name, university: university.trim() || null })
      .eq("id", userId);
    setBusy(false);
    setStatus(error ? { tone: "error", text: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" } : { tone: "ok", text: "บันทึกแล้ว" });
  };

  return (
    <Section id="profile" title="โปรไฟล์" description="ผู้ซื้อจะเห็นชื่อนี้บนประกาศของคุณ">
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">ชื่อที่แสดง</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} disabled={!loaded} maxLength={40} required />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">มหาวิทยาลัย</span>
          <input
            className="field"
            value={university}
            onChange={(e) => setUniversity(e.target.value)}
            disabled={!loaded}
            maxLength={80}
            placeholder="ชื่อมหาวิทยาลัยของคุณ"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="btn-solid disabled:cursor-not-allowed disabled:opacity-40" disabled={busy || !loaded}>
            {busy ? "กำลังบันทึก…" : "บันทึกโปรไฟล์"}
          </button>
          <StatusLine status={status} />
        </div>
      </form>
    </Section>
  );
}

type PayoutAccount = { bank_code: string; last_digits: string; account_name: string };

// Where sales money (and refunds) are transferred. The full number is sent to Opn, not stored here.
function PayoutSection() {
  const { user } = useUser();
  const { request: kyc } = useVerified(user?.id);
  const kycName = kyc && kyc.status !== "rejected" ? kyc.fullName : "";
  const [account, setAccount] = useState<PayoutAccount | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [bankCode, setBankCode] = useState(BANKS[0].code);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    fetch("/api/payout-account")
      .then((r) => (r.ok ? r.json() : { account: null }))
      .catch(() => ({ account: null })) // offline: show the empty form instead of loading forever
      .then((d) => {
        setAccount(d.account ?? null);
        setEditing(!d.account);
        setLoaded(true);
      });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    // Sellers who verified their identity get paid only into an account in that name.
    if (kycName && namesMatch(kycName, accountName) === false)
      return setStatus({ tone: "error", text: `ชื่อบัญชีต้องตรงกับชื่อที่ยืนยันตัวตนไว้ (${kycName})` });
    setBusy(true);
    setStatus(null);
    const res = await fetch("/api/payout-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bankCode, accountNumber, accountName }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setStatus({ tone: "error", text: data.error ?? "บันทึกไม่สำเร็จ" });
      return;
    }
    setAccount(data.account);
    setEditing(false);
    setAccountNumber("");
    setStatus({ tone: "ok", text: data.startedPayouts ? `บันทึกแล้ว · เริ่มโอนเงินที่รออยู่ ${data.startedPayouts} รายการ` : "บันทึกแล้ว" });
  };

  return (
    <Section id="payout" title="บัญชีรับเงิน" description="เงินจากการขาย หรือเงินคืน จะโอนเข้าบัญชีนี้ ภายใน 1–2 วันทำการ">
      {!loaded ? (
        <div className="min-h-16" />
      ) : account && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface p-4">
          <div className="flex flex-col">
            <span className="font-semibold">{bankName(account.bank_code)}</span>
            <span className="text-sm text-fg-muted">
              {account.account_name} · เลขบัญชีลงท้าย {account.last_digits}
            </span>
          </div>
          <button type="button" className="btn-outline min-h-10 px-4 text-sm" onClick={() => setEditing(true)}>
            เปลี่ยนบัญชี
          </button>
        </div>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">ธนาคาร</span>
            <select className="field" value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
              {BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">เลขบัญชี</span>
            <input
              className="field"
              inputMode="numeric"
              autoComplete="off"
              value={accountNumber}
              onChange={(e) => setAccountNumber(onlyDigits(e.target.value, 15))}
              placeholder="ตัวเลขเท่านั้น เช่น 1234567890"
              required
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">ชื่อบัญชี (ตรงกับสมุดบัญชี{kycName ? ` และชื่อที่ยืนยันตัวตน: ${kycName}` : ""})</span>
            <input className="field" autoComplete="name" value={accountName} onChange={(e) => setAccountName(nameInput(e.target.value))} maxLength={100} required />
          </label>
          <p className="text-sm text-fg-muted">เราเก็บแค่ธนาคารและเลข 4 หลักท้าย เลขบัญชีเต็มส่งให้ Opn ผู้ให้บริการชำระเงินเท่านั้น</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn-solid disabled:cursor-not-allowed disabled:opacity-40" disabled={busy}>
              {busy ? "กำลังบันทึก…" : "บันทึกบัญชีรับเงิน"}
            </button>
            {account && (
              <button type="button" className="btn-outline" disabled={busy} onClick={() => setEditing(false)}>
                ยกเลิก
              </button>
            )}
          </div>
        </form>
      )}
      <StatusLine status={status} />
    </Section>
  );
}

function PasswordSection({ email }: { email: string }) {
  const supabase = getSupabase()!;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return setStatus({ tone: "error", text: "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัว" });
    if (next !== confirm) return setStatus({ tone: "error", text: "รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน" });
    setBusy(true);
    // Re-check the current password first, so someone using an unlocked device can't change it.
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password: current });
    if (authError) {
      setBusy(false);
      return setStatus({ tone: "error", text: "รหัสผ่านปัจจุบันไม่ถูกต้อง" });
    }
    const { error } = await supabase.auth.updateUser({ password: next });
    setBusy(false);
    if (error) return setStatus({ tone: "error", text: "เปลี่ยนรหัสผ่านไม่สำเร็จ" });
    setCurrent("");
    setNext("");
    setConfirm("");
    setStatus({ tone: "ok", text: "เปลี่ยนรหัสผ่านแล้ว" });
  };

  return (
    <Section id="account" title="บัญชีและความปลอดภัย">
      <p className="text-sm text-fg-muted">
        อีเมล: <b className="font-semibold text-fg">{email}</b>
      </p>
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">รหัสผ่านปัจจุบัน</span>
          <input className="field" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </label>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-4">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">
              รหัสผ่านใหม่ <span className="font-normal text-fg-muted">(8 ตัวขึ้นไป)</span>
            </span>
            <input className="field" type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">ยืนยันรหัสผ่านใหม่</span>
            <input className="field" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="btn-solid disabled:cursor-not-allowed disabled:opacity-40" disabled={busy}>
            {busy ? "กำลังเปลี่ยน…" : "เปลี่ยนรหัสผ่าน"}
          </button>
          <StatusLine status={status} />
        </div>
      </form>
    </Section>
  );
}

const THEMES: { id: ThemeChoice; label: string; hint: string }[] = [
  { id: "system", label: "ตามเครื่อง", hint: "สว่างหรือมืดตามที่ตั้งไว้ในมือถือหรือคอม" },
  { id: "light", label: "สว่าง", hint: "พื้นครีม ตัวอักษรดำ" },
  { id: "dark", label: "กลางคืน", hint: "พื้นมืด สบายตาตอนกลางคืน" },
];

function ThemeChoiceField() {
  const choice = useThemeChoice();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">ธีม</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {THEMES.map((t) => (
          <label
            key={t.id}
            className={`flex min-h-12 cursor-pointer flex-col gap-1 rounded-xl border p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg ${
              choice === t.id ? "border-fg bg-surface" : "border-line-strong"
            }`}
          >
            <span className="flex items-center gap-2 font-semibold">
              <input type="radio" name="theme" value={t.id} checked={choice === t.id} onChange={() => setThemeChoice(t.id)} className="h-4 w-4 accent-[var(--fg)]" />
              {t.label}
            </span>
            <span className="text-sm text-fg-muted">{t.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Shown in both languages, so someone who can't read Thai can still find it.
const LANGS: { id: Lang; label: string }[] = [
  { id: "th", label: "ไทย" },
  { id: "en", label: "English" },
];

function LanguageField() {
  const lang = useLang();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">ภาษา / Language</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {LANGS.map((l) => (
          <label
            key={l.id}
            className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border p-4 font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg ${
              lang === l.id ? "border-fg bg-surface" : "border-line-strong"
            }`}
          >
            <input type="radio" name="lang" value={l.id} checked={lang === l.id} onChange={() => setLang(l.id)} className="h-4 w-4 accent-[var(--fg)]" />
            {l.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// A labelled on/off switch. Off: dark knob on a light track. On: light knob on a black track.
// Both keep 3:1 contrast.
function SwitchField({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span>
        <b className="font-semibold">{label}</b>
        <br />
        <span className="text-sm text-fg-muted">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`relative h-8 w-14 flex-none rounded-full border transition ${on ? "border-inverse bg-inverse" : "border-line-strong bg-page"}`}
      >
        <span className={`absolute top-[3px] h-6 w-6 rounded-full transition-all ${on ? "left-7 bg-page" : "left-[3px] bg-fg-muted"}`} />
      </button>
    </div>
  );
}

function DisplaySection() {
  const reduce3D = useReduce3D();
  const chatSound = useChatSound();
  return (
    <Section id="display" title="การแสดงผล" description="ตั้งค่าเฉพาะเครื่องนี้">
      <LanguageField />
      <ThemeChoiceField />
      <SwitchField
        label="ลดเอฟเฟกต์ 3D และการเคลื่อนไหว"
        hint="ช่วยให้เครื่องที่ช้าลื่นขึ้น และสบายตาขึ้น"
        on={reduce3D}
        onChange={setReduce3D}
      />
      <SwitchField label="เสียงแจ้งเตือนแชต" hint="มีเสียงเมื่อมีข้อความใหม่เข้ามา" on={chatSound} onChange={setChatSound} />
      <TourResetField />
    </Section>
  );
}

function DangerSection() {
  const supabase = getSupabase()!;
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  return (
    <Section id="danger" tone="warn" title="ออกจากระบบทุกอุปกรณ์" description="ใช้เมื่อลืมออกจากระบบที่เครื่องอื่น หรือคิดว่ามีคนอื่นใช้บัญชีของคุณ">
      {confirming ? (
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            className="btn-outline border-tone-warn text-tone-warn hover:bg-tone-warn hover:text-page"
            onClick={async () => {
              await supabase.auth.signOut({ scope: "global" });
              router.replace("/login");
              router.refresh();
            }}
          >
            ยืนยัน ออกจากระบบทุกเครื่อง
          </button>
          <button type="button" className="btn-outline" onClick={() => setConfirming(false)}>
            ยกเลิก
          </button>
        </div>
      ) : (
        <button type="button" className="btn-outline self-start border-tone-warn text-tone-warn hover:bg-tone-warn hover:text-page" onClick={() => setConfirming(true)}>
          ออกจากระบบทุกอุปกรณ์…
        </button>
      )}
    </Section>
  );
}

export default function SettingsPage() {
  const { user, ready } = useUser();
  const supabase = getSupabase();

  let body: React.ReactNode;
  if (!supabase) {
    body = <div className="rounded-2xl border border-line p-8 text-center text-fg-muted">ยังไม่ได้เชื่อมต่อฐานข้อมูล (ดู SETUP.md)</div>;
  } else if (!ready) {
    body = <div className="min-h-60" />;
  } else if (!user) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line px-6 py-12 text-center">
        <p className="type-h3">เข้าสู่ระบบเพื่อตั้งค่าบัญชี</p>
        <Link href="/login?next=/settings" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else {
    body = (
      <>
        <ProfileSection userId={user.id} />
        <PayoutSection />
        {/* Google-only accounts have no password to change. */}
        {(user.app_metadata?.providers ?? ["email"]).includes("email") ? (
          <PasswordSection email={user.email ?? ""} />
        ) : (
          <Section id="account" title="บัญชีและความปลอดภัย">
            <p className="text-sm text-fg-muted">
              อีเมล: <b className="font-semibold text-fg">{user.email}</b>
            </p>
            <p className="flex items-center gap-2 text-sm text-fg-muted">
              <span className="rounded-full border border-line-strong px-2 py-1 text-xs font-semibold text-fg">Google</span>
              บัญชีนี้เข้าสู่ระบบด้วย Google จึงไม่มีรหัสผ่านให้เปลี่ยน จัดการความปลอดภัยได้ที่บัญชี Google ของคุณ
            </p>
          </Section>
        )}
        <DangerSection />
      </>
    );
  }

  return (
    <main className="page-width pt-8 pb-16">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={[{ label: "ตั้งค่า" }]} />
          <h1 className="type-h1">ตั้งค่า</h1>
        </div>
        {/* Device-only, so it works without an account. First, so the theme is easy to find. */}
        <DisplaySection />
        {body}
      </div>
    </main>
  );
}
