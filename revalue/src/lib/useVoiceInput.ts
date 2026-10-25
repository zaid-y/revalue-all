"use client";

import { useEffect, useRef, useState } from "react";
import { currentLang } from "./prefs";

// Minimal typing for the Web Speech API (Chrome exposes it as webkitSpeechRecognition).
type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// Thai speech-to-text in the browser. Calls onText with the final transcript, onError with the
// browser's error code ("no-speech" when nothing was said, "not-allowed" when the mic is blocked).
export function useVoiceInput(onText: (text: string) => void, onError?: (code: string) => void) {
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const handler = useRef(onText);
  const errorHandler = useRef(onError);

  useEffect(() => {
    handler.current = onText;
    errorHandler.current = onError;
  }, [onText, onError]);

  useEffect(() => () => rec.current?.stop(), []);

  const stop = () => rec.current?.stop();
  // Returns false when the browser has no speech recognition.
  const start = () => {
    if (listening) return true;
    const Ctor = getCtor();
    if (!Ctor) {
      alert("เบราว์เซอร์นี้ยังไม่รองรับการพูด ลองใช้ Chrome หรือพิมพ์แทน");
      return false;
    }
    const r = new Ctor();
    r.lang = currentLang() === "en" ? "en-US" : "th-TH"; // Settings → Language
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript ?? "";
      if (text) handler.current(text);
    };
    r.onend = () => setListening(false);
    r.onerror = (e) => {
      setListening(false);
      errorHandler.current?.(e.error);
    };
    rec.current = r;
    setListening(true);
    r.start();
    return true;
  };

  const toggle = () => void (listening ? stop() : start());

  return { listening, toggle, start, stop };
}
