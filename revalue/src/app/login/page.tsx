"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { safeNext } from "@/lib/safeRedirect";
import { getSupabase } from "@/lib/supabase/client";
import Breadcrumb from "@/components/Breadcrumb";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const googleFailed = params.get("error") === "google";
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);
  const supabase = getSupabase();

  if (!supabase) {
    return (
      <div role="status" className="flex flex-col gap-5 rounded-2xl border border-line p-6">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-surface">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 15l6-6" />
              <path d="M11 6l.5-.5a4 4 0 0 1 5.7 5.7L16.5 12" />
              <path d="M13 18l-.5.5a4 4 0 0 1-5.7-5.7L7.5 12" />
              <path d="M4 4l16 16" />
            </svg>
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">ระบบสมาชิกยังไม่ได้เชื่อมต่อ</h2>
            <p className="text-fg-muted">
              ตอนนี้เว็บเปิดอยู่ในโหมดตัวอย่าง ดูสินค้าและลองสแกนรูปได้ แต่ยังสมัครสมาชิก เข้าสู่ระบบ และโพสต์ขายไม่ได้
            </p>
          </div>
        </div>
        <p className="rounded-lg bg-surface px-4 py-3 text-sm">
          <b className="font-semibold">สำหรับทีมพัฒนา:</b> ใส่ค่า <code className="font-mono text-sm">NEXT_PUBLIC_SUPABASE_URL</code> และ{" "}
          <code className="font-mono text-sm">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> ในไฟล์ <code className="font-mono text-sm">.env.local</code>{" "}
          แล้วรีสตาร์ทเซิร์ฟเวอร์ ดูขั้นตอนใน SETUP.md
        </p>
        <Link href="/" className="btn-solid self-start">
          กลับไปดูสินค้า
        </Link>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const { data, error } =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) {
      setMessage({ tone: "error", text: mode === "signin" ? "อีเมลหรือรหัสผ่านไม่ถูกต้อง" : error.message });
      return;
    }
    if (mode === "signup" && !data.session) {
      setMessage({ tone: "info", text: "ส่งลิงก์ยืนยันไปที่อีเมลแล้ว กดยืนยันแล้วกลับมาเข้าสู่ระบบ" });
      return;
    }
    router.replace(next);
    router.refresh();
  };

  const google = async () => {
    setMessage(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) setMessage({ tone: "error", text: "เปิดหน้าเข้าสู่ระบบ Google ไม่สำเร็จ" });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <button type="button" onClick={google} className="btn-outline min-h-14 gap-3 bg-page hover:bg-fg hover:text-page">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.6 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.4-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        เข้าสู่ระบบด้วย Google
      </button>
      <p className="-mt-1 text-center text-xs text-fg-muted">
        การเข้าสู่ระบบด้วย Google ถือว่าคุณยอมรับ{" "}
        <Link href="/terms" className="font-medium text-fg underline underline-offset-2">ข้อตกลงการใช้งาน</Link> และ{" "}
        <Link href="/privacy" className="font-medium text-fg underline underline-offset-2">นโยบายความเป็นส่วนตัว</Link>
      </p>
      {googleFailed && (
        <p role="alert" className="tone-warn rounded-lg bg-surface px-4 py-3 text-sm">
          เข้าสู่ระบบด้วย Google ไม่สำเร็จหรือถูกยกเลิก ลองใหม่อีกครั้ง
        </p>
      )}
      <div className="flex items-center gap-3 text-xs text-fg-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        หรือใช้อีเมล
        <span className="h-px flex-1 bg-line" />
      </div>

      <div role="tablist" aria-label="เข้าสู่ระบบหรือสมัคร" className="grid grid-cols-2 gap-1 rounded-full bg-surface p-1">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 rounded-full text-sm transition-colors ${mode === m ? "bg-inverse font-semibold text-on-inverse" : "hover:bg-surface-strong"}`}
          >
            {m === "signin" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-2">
        <span className="text-sm font-medium">อีเมล</span>
        <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-medium">
          รหัสผ่าน <span className="font-normal text-fg-muted">(อย่างน้อย 8 ตัว)</span>
        </span>
        <input
          className="field"
          type="password"
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      {mode === "signup" && (
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-[#111111]" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
          <span>
            ฉันยอมรับ <Link href="/terms" className="font-medium underline underline-offset-2">ข้อตกลงการใช้งาน</Link> และ{" "}
            <Link href="/privacy" className="font-medium underline underline-offset-2">นโยบายความเป็นส่วนตัว</Link>
          </span>
        </label>
      )}

      <div aria-live="polite">
        {message && (
          <p className={`rounded-lg bg-surface px-4 py-3 text-sm ${message.tone === "error" ? "tone-warn" : "tone-fair"}`}>{message.text}</p>
        )}
      </div>

      <button type="submit" className="btn-solid min-h-14 disabled:cursor-not-allowed disabled:opacity-40" disabled={busy || (mode === "signup" && !consent)}>
        {busy ? "กำลังดำเนินการ…" : mode === "signin" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-col gap-8 px-4 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "เข้าสู่ระบบ" }]} />
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl">เข้าสู่ ReValue</h1>
      </div>
      <Suspense fallback={<div className="min-h-80" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
