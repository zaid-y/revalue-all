"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { safeNext } from "@/lib/safeRedirect";
import { getSupabase } from "@/lib/supabase/client";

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
      <div className="glass rounded-3xl p-6 text-center text-[#d5dce6]">
        ยังไม่ได้เชื่อมต่อ Supabase ดูวิธีตั้งค่าใน <code>SETUP.md</code>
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
    <form onSubmit={submit} className="glass-strong flex flex-col gap-4 rounded-[30px] p-6">
      <button type="button" onClick={google} className="btn-glass min-h-[52px] gap-3">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.6 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.4-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        เข้าสู่ระบบด้วย Google
      </button>
      <p className="-mt-1 text-center text-xs text-muted">
        การเข้าสู่ระบบด้วย Google ถือว่าคุณยอมรับ{" "}
        <Link href="/terms" className="text-gold-soft underline">ข้อตกลงการใช้งาน</Link> และ{" "}
        <Link href="/privacy" className="text-gold-soft underline">นโยบายความเป็นส่วนตัว</Link>
      </p>
      {googleFailed && (
        <p role="alert" className="rounded-2xl bg-[rgba(255,120,100,0.15)] px-3.5 py-2.5 text-sm text-[#ffd6cf]">
          เข้าสู่ระบบด้วย Google ไม่สำเร็จหรือถูกยกเลิก ลองใหม่อีกครั้ง
        </p>
      )}
      <div className="flex items-center gap-3 text-xs text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-white/15" />
        หรือใช้อีเมล
        <span className="h-px flex-1 bg-white/15" />
      </div>

      <div role="tablist" aria-label="เข้าสู่ระบบหรือสมัคร" className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white/5 p-1">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 rounded-xl text-sm ${mode === m ? "bg-white font-semibold text-navy" : "text-ink"}`}
          >
            {m === "signin" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">อีเมล</span>
        <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted">รหัสผ่าน (อย่างน้อย 8 ตัว)</span>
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
        <label className="flex items-start gap-2.5 text-sm text-[#d5dce6]">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-[#e4b028]" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
          <span>
            ฉันยอมรับ <Link href="/terms" className="text-gold-soft underline">ข้อตกลงการใช้งาน</Link> และ{" "}
            <Link href="/privacy" className="text-gold-soft underline">นโยบายความเป็นส่วนตัว</Link>
          </span>
        </label>
      )}

      <div aria-live="polite">
        {message && (
          <p className={`rounded-2xl px-3.5 py-2.5 text-sm ${message.tone === "error" ? "bg-[rgba(255,120,100,0.15)] text-[#ffd6cf]" : "bg-[rgba(110,220,140,0.12)] text-[#d9f3df]"}`}>
            {message.text}
          </p>
        )}
      </div>

      <button type="submit" className="btn-gold min-h-[52px]" disabled={busy || (mode === "signup" && !consent)}>
        {busy ? "กำลังดำเนินการ…" : mode === "signin" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="mx-auto flex max-w-[440px] flex-col gap-5 px-4 pt-10 pb-16">
      <h1 className="font-display text-3xl font-bold text-white">เข้าสู่ ReValue</h1>
      <Suspense fallback={<div className="min-h-80" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
