"use client";

import Link from "next/link";
import { useState } from "react";
import { useVoiceInput } from "@/lib/useVoiceInput";
import { VOICE_OPEN_EVENT } from "./VoiceAssistant";

// Gemini-style chat box in the home hero, for talking to ReValue AI only:
// + (sell with a photo), the text and the mic. Sending opens the assistant with the text.
export default function HeroSearch() {
  const [q, setQ] = useState("");

  const send = (text: string) => {
    window.dispatchEvent(new CustomEvent(VOICE_OPEN_EVENT, { detail: text.trim() }));
    setQ("");
  };

  const voice = useVoiceInput(send);

  return (
    <div data-tour="search" className="hero-chat w-full shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(q);
        }}
        className="hero-chat-inner flex h-16 items-center gap-1 pr-2 pl-2"
      >
        <Link href="/sell" aria-label="ลงขายด้วยรูป" title="ลงขายด้วยรูป" className="flex h-12 w-12 flex-none items-center justify-center rounded-full hover:bg-surface">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
        <label htmlFor="hero-q" className="sr-only">
          พิมพ์ถึง ReValue AI
        </label>
        {/* No outline of its own: the whole bar glows brighter while typing (see .hero-chat:focus-within). */}
        <input
          id="hero-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          enterKeyHint="send"
          placeholder={voice.listening ? "กำลังฟัง… พูดได้เลย" : "ถาม ReValue AI"}
          className="h-12 min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-muted focus-visible:outline-none"
        />
        <button
          type="button"
          onClick={voice.toggle}
          aria-label={voice.listening ? "หยุดฟัง" : "พูดกับ AI"}
          aria-pressed={voice.listening}
          className={`flex h-12 w-12 flex-none items-center justify-center rounded-full bg-inverse text-on-inverse transition-transform motion-safe:hover:scale-105 ${
            voice.listening ? "ring-[3px] ring-accent motion-safe:animate-pulse" : ""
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
