"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useVoiceInput } from "@/lib/useVoiceInput";
import { VOICE_OPEN_EVENT } from "./VoiceAssistant";

// Big search box in the home hero. Switch "ถาม AI" off: search listings. On: the text goes to ReValue AI.
export default function HeroSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [ai, setAi] = useState(false);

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
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(q);
      }}
      className={`flex h-14 w-full items-center gap-1 rounded-full pr-2 pl-1 transition-colors ${
        ai ? "ai-scope ai-pill" : "bg-surface focus-within:bg-surface-strong hover:bg-surface-strong"
      }`}
    >
      <label htmlFor="hero-q" className="sr-only">
        {ai ? "พิมพ์ถึง ReValue AI" : "ค้นหาสินค้ามือสอง"}
      </label>
      <button type="submit" aria-label={ai ? "ส่งถึง AI" : "ค้นหา"} className="flex h-12 w-12 flex-none items-center justify-center rounded-full">
        {ai ? (
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
            <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
            <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
          </svg>
        ) : (
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-5-5" />
          </svg>
        )}
      </button>
      <input
        id="hero-q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={voice.listening ? "กำลังฟัง… พูดได้เลย" : ai ? "ถาม AI เช่น อยากได้คีย์บอร์ด งบ 1,000" : "ค้นหาของมือสอง"}
        className="h-12 min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-muted"
      />
      <button
        type="button"
        onClick={voice.toggle}
        aria-label={voice.listening ? "หยุดฟัง" : ai ? "พูดกับ AI" : "ค้นหาด้วยเสียง"}
        aria-pressed={voice.listening}
        className={`flex h-11 w-11 flex-none items-center justify-center rounded-full transition-colors ${
          voice.listening ? "bg-inverse text-on-inverse motion-safe:animate-pulse" : "hover:bg-surface-strong"
        }`}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0" />
          <path d="M12 18v3" />
        </svg>
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={ai}
        onClick={() => setAi(!ai)}
        className="flex min-h-11 flex-none items-center gap-2 rounded-full px-2 text-sm font-medium whitespace-nowrap"
      >
        ถาม AI
        <span aria-hidden="true" className={`relative h-6 w-10 rounded-full border transition-colors ${ai ? "border-inverse bg-inverse" : "border-line-strong bg-page"}`}>
          <span
            className={`absolute top-1/2 left-0.5 h-4 w-4 -translate-y-1/2 rounded-full transition-transform motion-reduce:transition-none ${
              ai ? "translate-x-4 bg-on-inverse" : "bg-fg-muted"
            }`}
          />
        </span>
      </button>
    </form>
  );
}
