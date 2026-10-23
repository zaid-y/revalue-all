"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useUser } from "@/lib/data";
import { setReduce3D, useReduce3D } from "@/lib/prefs";
import { getSupabase } from "@/lib/supabase/client";
import Breadcrumb from "@/components/Breadcrumb";

type Status = { tone: "ok" | "error"; text: string } | null;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-t border-line pt-6">
      <div>
        <h2 id={id} className="text-xl font-semibold">
          {title}
        </h2>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
      </div>
      {children}
    </section>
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
            placeholder="เช่น [ชื่อมหาวิทยาลัย]"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-solid disabled:cursor-not-allowed disabled:opacity-40" disabled={busy || !loaded}>
            {busy ? "กำลังบันทึก…" : "บันทึกโปรไฟล์"}
          </button>
          <StatusLine status={status} />
        </div>
      </form>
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
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-solid disabled:cursor-not-allowed disabled:opacity-40" disabled={busy}>
            {busy ? "กำลังเปลี่ยน…" : "เปลี่ยนรหัสผ่าน"}
          </button>
          <StatusLine status={status} />
        </div>
      </form>
    </Section>
  );
}

function DisplaySection() {
  const reduce3D = useReduce3D();
  return (
    <Section id="display" title="การแสดงผล" description="ตั้งค่าเฉพาะเครื่องนี้">
      <div className="flex items-center justify-between gap-4">
        <span>
          <b className="font-semibold">ลดเอฟเฟกต์ 3D และการเคลื่อนไหว</b>
          <br />
          <span className="text-sm text-fg-muted">ช่วยให้เครื่องที่ช้าลื่นขึ้น และสบายตาขึ้น</span>
        </span>
        {/* Off: dark knob on a light track. On: light knob on a black track. Both keep 3:1 contrast. */}
        <button
          type="button"
          role="switch"
          aria-checked={reduce3D}
          aria-label="ลดเอฟเฟกต์ 3D และการเคลื่อนไหว"
          onClick={() => setReduce3D(!reduce3D)}
          className={`relative h-8 w-14 flex-none rounded-full border transition ${reduce3D ? "border-inverse bg-inverse" : "border-line-strong bg-page"}`}
        >
          <span className={`absolute top-[3px] h-6 w-6 rounded-full transition-all ${reduce3D ? "left-7 bg-page" : "left-[3px] bg-fg-muted"}`} />
        </button>
      </div>
    </Section>
  );
}

function DangerSection() {
  const supabase = getSupabase()!;
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  return (
    <section aria-labelledby="danger" className="flex flex-col gap-3 border-t border-line pt-6">
      <h2 id="danger" className="tone-warn text-xl font-semibold">
        ออกจากระบบทุกอุปกรณ์
      </h2>
      <p className="text-sm text-fg-muted">ใช้เมื่อลืมออกจากระบบที่เครื่องอื่น หรือคิดว่ามีคนอื่นใช้บัญชีของคุณ</p>
      {confirming ? (
        <div className="flex flex-wrap gap-3">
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
    </section>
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
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-line p-10 text-center">
        <p className="text-lg font-semibold">เข้าสู่ระบบเพื่อตั้งค่าบัญชี</p>
        <Link href="/login?next=/settings" className="btn-solid">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  } else {
    body = (
      <>
        <ProfileSection userId={user.id} />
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
      <div className="flex max-w-[760px] flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={[{ label: "ตั้งค่า" }]} />
          <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">ตั้งค่า</h1>
        </div>
        {body}
        {/* Device-only, so it works without an account (the home page has 3D). */}
        <DisplaySection />
      </div>
    </main>
  );
}
