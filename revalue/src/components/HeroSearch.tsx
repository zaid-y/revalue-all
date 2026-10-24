"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useVoiceInput } from "@/lib/useVoiceInput";
import { VOICE_OPEN_EVENT } from "./VoiceAssistant";

type Mode = "ai" | "search";
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "ai", label: "ReValue AI", hint: "ถามหาของ หรือบอกของที่อยากขาย" },
  { id: "search", label: "ค้นหา", hint: "ค้นหาประกาศตามคำ" },
];

// Gemini-style chat box in the home hero: + (sell with a photo), the text, a mode menu and the mic.
// AI mode sends the text to ReValue AI; search mode searches listings.
export default function HeroSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>("ai");
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const ai = mode === "ai";

  // Close the mode menu on an outside click or Escape.
  useEffect(() => {
    if (!menu) return;
    const click = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", click);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);

  const go = (text: string) => {
    const query = text.trim();
    if (ai) {
      window.dispatchEvent(new CustomEvent(VOICE_OPEN_EVENT, { detail: query }));
      setQ("");
      return;
    }
    if (query) router.push(`/?q=${encodeURIComponent(query)}#listings`);
  };

  const voice = useVoiceInput((text) => {
    setQ(text);
    go(text);
  });

  return (
    <div className="hero-chat ai-scope w-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        className="hero-chat-inner flex h-16 items-center gap-1 pr-2 pl-2 text-fg"
      >
        <Link href="/sell" aria-label="ลงขายด้วยรูป" title="ลงขายด้วยรูป" className="flex h-12 w-12 flex-none items-center justify-center rounded-full hover:bg-surface-strong">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
        <label htmlFor="hero-q" className="sr-only">
          {ai ? "พิมพ์ถึง ReValue AI" : "ค้นหาสินค้ามือสอง"}
        </label>
        <input
          id="hero-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          enterKeyHint={ai ? "send" : "search"}
          placeholder={voice.listening ? "กำลังฟัง… พูดได้เลย" : ai ? "ถาม AI เช่น อยากได้คีย์บอร์ด งบ 1,000" : "ค้นหาของมือสอง"}
          className="h-12 min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-muted"
        />

        <div ref={menuRef} className="relative flex-none">
          <button
            type="button"
            onClick={() => setMenu(!menu)}
            aria-haspopup="true"
            aria-expanded={menu}
            aria-label={`โหมด: ${ai ? "ReValue AI" : "ค้นหา"} (เปลี่ยนโหมด)`}
            className="flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-medium whitespace-nowrap hover:bg-surface-strong"
          >
            <span className={ai ? "text-accent" : ""}>{ai ? "AI" : "ค้นหา"}</span>
            <span className="hidden text-fg-muted sm:inline">{ai ? "ReValue" : "ประกาศ"}</span>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${menu ? "rotate-180" : ""}`}>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          {menu && (
            <ul className="absolute top-full right-0 z-30 mt-2 w-64 rounded-2xl border border-line bg-page p-1 text-left shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
              {MODES.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-pressed={mode === m.id}
                    onClick={() => {
                      setMode(m.id);
                      setMenu(false);
                      document.getElementById("hero-q")?.focus();
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 hover:bg-surface-strong"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-semibold">{m.label}</span>
                      <span className="text-xs text-fg-muted">{m.hint}</span>
                    </span>
                    {mode === m.id && (
                      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-accent">
                        <path d="M5 12l5 5 9-10" />
                      </svg>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={voice.toggle}
          aria-label={voice.listening ? "หยุดฟัง" : ai ? "พูดกับ AI" : "ค้นหาด้วยเสียง"}
          aria-pressed={voice.listening}
          className={`flex h-12 w-12 flex-none items-center justify-center rounded-full transition-colors ${
            voice.listening ? "bg-inverse text-on-inverse motion-safe:animate-pulse" : "hover:bg-surface-strong"
          }`}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0" />
            <path d="M12 18v3" />
          </svg>
        </button>
      </form>
    </div>
  );
}
