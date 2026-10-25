"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatBaht } from "@/lib/listings";
import { useVoiceInput } from "@/lib/useVoiceInput";
import { currentLang } from "@/lib/prefs";

type Found = { id: string; title: string; price: number; photoUrl: string | null; badge: { label: string; tone: string } };
type Msg = { role: "user" | "assistant"; content: string; results?: Found[] };

// Read by the sell page after the photo scan.
export const VOICE_SELL_KEY = "revalue.voiceSell";
// Hand-off of the photo taken in the assistant to the sell page, and the scan result back.
export const voicePhoto: { file: File | null } = { file: null };
export const VOICE_PHOTO_EVENT = "revalue.voicePhoto";
export const VOICE_SCAN_DONE_EVENT = "revalue.voiceScanDone";
// Opens the assistant from elsewhere (the hero search with "ถาม AI" on); detail is the text to send, if any.
export const VOICE_OPEN_EVENT = "revalue.voiceOpen";
// The home hero says whether its AI search box is on screen (detail: boolean); the floating pill hides meanwhile.
export const HERO_AI_EVENT = "revalue.heroAi";

let audio: AudioContext | null = null;
let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
let speakId = 0;
let doneSpeaking: (() => void) | null = null; // resolves the current speak() when it's cut off

function stopSpeaking() {
  speakId++;
  doneSpeaking?.();
  doneSpeaking = null;
  void reader?.cancel(); // also tells the server to stop asking Gemini
  reader = null;
  void audio?.close(); // stops every queued piece at once
  audio = null;
  window.speechSynthesis?.cancel();
}

// Plays streamed 16-bit mono PCM as it arrives: each piece is queued right after the previous one.
// Resolves when the last piece has finished playing.
async function playStream(res: Response, id: number) {
  const rate = Number(res.headers.get("X-Sample-Rate")) || 24000;
  const ctx = new AudioContext();
  void ctx.resume(); // created after a network wait, so some browsers start it paused
  audio = ctx;
  reader = res.body!.getReader();
  let at = 0;
  let carry: Uint8Array | null = null; // a byte left over when a piece splits a sample in two
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    if (id !== speakId) return;
    let bytes = r.value;
    if (carry) {
      const joined = new Uint8Array(carry.length + bytes.length);
      joined.set(carry);
      joined.set(bytes, carry.length);
      bytes = joined;
      carry = null;
    }
    if (bytes.length % 2) {
      carry = bytes.slice(-1);
      bytes = bytes.slice(0, -1);
    }
    if (!bytes.length) continue;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const buf = ctx.createBuffer(1, bytes.length / 2, rate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = view.getInt16(i * 2, true) / 32768;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    at = Math.max(at, ctx.currentTime + 0.05); // a small lead so the first piece doesn't click
    src.start(at);
    at += buf.duration;
  }
  if (id === speakId) await new Promise((r) => setTimeout(r, Math.max(0, (at - ctx.currentTime) * 1000)));
}

// Thai system voices known to be male (Windows: Pattara; Edge: Niwat).
const MALE_VOICE = /pattara|niwat/i;

// Natural Gemini voice from /api/tts; the browser's own Thai voice if that fails.
// Resolves when the reply has been spoken (or was cut off), so hands-free mode knows when to listen again.
function speak(text: string) {
  stopSpeaking();
  return new Promise<void>((done) => {
    doneSpeaking = done;
    speakNow(text, speakId).catch(() => done());
  });
}

async function speakNow(text: string, id: number) {
  const finish = () => id === speakId && doneSpeaking?.();
  try {
    const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    if (!res.ok || !res.body) throw new Error();
    if (id !== speakId) return void res.body.cancel(); // muted, closed or a newer reply meanwhile
    await playStream(res, id);
    finish();
  } catch {
    // Some audio already played: don't repeat the reply in the backup voice.
    if (audio && audio.currentTime > 0) return finish();
    if (id !== speakId || !window.speechSynthesis) return finish();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = currentLang() === "en" ? "en-US" : "th-TH";
    // The assistant speaks as a woman: prefer female Thai voices (Edge's Premwadee/Achara, Google's Thai),
    // neural ones first. Windows' only built-in Thai voice, Pattara, is male, so lift its pitch instead.
    const th = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").startsWith(u.lang.slice(0, 2)));
    const female = th.filter((v) => !MALE_VOICE.test(v.name));
    u.voice = female.find((v) => /natural|online/i.test(v.name)) ?? female[0] ?? th[0] ?? null;
    if (!u.voice || MALE_VOICE.test(u.voice.name)) u.pitch = 1.6;
    u.onend = u.onerror = finish;
    speechSynthesis.speak(u);
  }
}

const MicIcon = () => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0" />
    <path d="M12 18v3" />
  </svg>
);

// Green neon "ring wave" orb with the mic inside; the wave speeds up while listening.
function AiRing({ size, active = false, className = "" }: { size: number; active?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`ai-ring ${className}`} data-active={active} style={{ width: size, height: size }}>
      <MicIcon />
    </span>
  );
}

// Sound bars of different heights.
function Wave({ bars, height }: { bars: number[]; height: number }) {
  return (
    <span aria-hidden="true" className="ai-wave" style={{ height }}>
      {bars.map((h, i) => (
        <span key={i} style={{ height: `${h}%`, animationDelay: `${-((i * 137) % 900)}ms` }} />
      ))}
    </span>
  );
}

const LeafIcon = () => (
  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#34f5a0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 19c0-8 5-14 15-15-1 10-7 15-15 15z" fill="rgba(52,245,160,0.2)" />
    <path d="M5 19c3-4 6-7 10-9" />
  </svg>
);

// Floating "talk to shop or sell" helper, on every page.
export default function VoiceAssistant() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);
  const [awaitingPhoto, setAwaitingPhoto] = useState(false);
  // Hands-free: after each spoken reply the mic turns on again by itself, so nothing needs tapping.
  const [handsFree, setHandsFree] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  const sayId = useRef(0);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!open || muted) stopSpeaking();
  }, [open, muted]);

  const say = async (reply: string) => {
    if (mutedRef.current) return;
    // English mode: the page shows English, so the voice says the same (texts made on this device are Thai).
    if (currentLang() === "en") {
      const { EN } = await import("@/lib/i18n/en");
      const { makeTranslator } = await import("@/lib/i18n/translate");
      reply = makeTranslator(EN)(reply) ?? reply;
    }
    const n = ++sayId.current;
    setSpeaking(true);
    await speak(reply);
    if (n === sayId.current) setSpeaking(false);
  };

  const send = async (said: string) => {
    const content = said.trim();
    if (!content || busy) return;
    const history = [...msgs, { role: "user" as const, content }];
    setMsgs(history);
    setText("");
    setBusy(true);
    let reply = "ผู้ช่วยตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้ง";
    let results: Found[] = [];
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })), lang: currentLang() }),
      });
      const data = await res.json();
      if (!res.ok) reply = data.error ?? reply;
      else {
        reply = data.reply;
        results = data.results ?? [];
        // "พาไปหน้าลงขาย" / "พาไปร้าน…": the server only returns known pages and real shops.
        if (typeof data.goTo === "string" && data.goTo.startsWith("/")) router.push(data.goTo);
        // The assistant asks about the item first; go to the sell page once it has enough.
        if (data.intent === "sell" && data.sell?.ready) {
          try {
            sessionStorage.setItem(VOICE_SELL_KEY, JSON.stringify(data.sell));
          } catch {}
          setAwaitingPhoto(true);
        }
      }
    } catch {}
    setMsgs([...history, { role: "assistant", content: reply, results }]);
    setBusy(false);
    void say(reply);
  };

  // A blocked or broken mic would make hands-free retry forever, so it turns off instead.
  const voice = useVoiceInput(send, (code) => {
    if (code === "no-speech" || code === "aborted") return;
    setHandsFree(false);
    setMsgs((m) => [...m, { role: "assistant", content: "ไมค์ใช้งานไม่ได้ ปิดโหมดแฮนด์ฟรีแล้วค่ะ ลองอนุญาตไมค์ในเบราว์เซอร์แล้วเปิดใหม่" }]);
  });

  // Hands-free loop: listen whenever the assistant is idle (not thinking, speaking or waiting for a photo).
  // Silence ends a listen with "no-speech", and this starts the next one.
  useEffect(() => {
    if (!handsFree || !open || busy || speaking || voice.listening || awaitingPhoto) return;
    const t = setTimeout(() => {
      if (!voice.start()) setHandsFree(false);
    }, 300);
    return () => clearTimeout(t);
  });
  const close = () => {
    setOpen(false);
    setHandsFree(false);
    voice.stop();
  };
  const toggleHandsFree = () => {
    if (handsFree) voice.stop();
    setHandsFree(!handsFree);
  };

  // Opened from the hero search: show the panel and send what was typed.
  const sendRef = useRef(send);
  const sayRef = useRef(say);
  useEffect(() => {
    sendRef.current = send;
    sayRef.current = say;
  });
  const [heroShowing, setHeroShowing] = useState(false);
  useEffect(() => {
    const openWith = (e: Event) => {
      setOpen(true);
      const said = (e as CustomEvent<string>).detail;
      if (said) void sendRef.current(said);
    };
    const hero = (e: Event) => setHeroShowing(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(VOICE_OPEN_EVENT, openWith);
    window.addEventListener(HERO_AI_EVENT, hero);
    return () => {
      window.removeEventListener(VOICE_OPEN_EVENT, openWith);
      window.removeEventListener(HERO_AI_EVENT, hero);
    };
  }, []);

  // The photo goes to the sell page, which scans it with the spoken details.
  const sendPhoto = (file: File | undefined) => {
    if (!file) return;
    voicePhoto.file = file;
    setAwaitingPhoto(false);
    setMsgs((m) => [...m, { role: "assistant", content: "กำลังให้ AI วิเคราะห์รูปและประเมินราคาค่ะ" }]);
    router.push("/sell");
    window.dispatchEvent(new Event(VOICE_PHOTO_EVENT)); // in case the sell page is already open
    close(); // the scan shows on the sell page
  };

  // Read the scan result aloud when it was started from here.
  useEffect(() => {
    const done = (e: Event) => {
      const said = (e as CustomEvent<string>).detail;
      setMsgs((m) => [...m, { role: "assistant", content: said }]);
      void sayRef.current(said);
    };
    window.addEventListener(VOICE_SCAN_DONE_EVENT, done);
    return () => window.removeEventListener(VOICE_SCAN_DONE_EVENT, done);
  }, []);

  return (
    <>
      {/* Siri-style glow around the screen while the mic is on. */}
      {voice.listening && <div aria-hidden="true" className="siri-edge" />}
      {!open && !heroShowing && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-tour="voice"
          className="ai-pill fixed bottom-[calc(92px+env(safe-area-inset-bottom))] left-1/2 z-40 flex h-14 -translate-x-1/2 items-center gap-3 pr-5 pl-2 transition-transform hover:scale-[1.03] md:bottom-6"
        >
          <AiRing size={40} />
          <span className="text-sm font-semibold whitespace-nowrap">พูดกับ ReValue AI</span>
          <Wave bars={[40, 80, 55, 100, 65, 35]} height={20} />
        </button>
      )}
      {open && (
        <section
          aria-label="ผู้ช่วย AI"
          className="ai-scope fixed inset-x-3 bottom-[calc(88px+env(safe-area-inset-bottom))] z-50 flex max-h-[70vh] flex-col rounded-3xl border border-[rgba(52,245,160,0.35)] bg-[rgba(7,19,14,0.88)] shadow-[0_0_40px_rgba(52,245,160,0.25),0_24px_60px_rgba(0,0,0,0.4)] backdrop-blur-xl md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[420px] md:-translate-x-1/2"
        >
          <header className="flex items-center gap-2 border-b border-line px-4 py-3">
            <LeafIcon />
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 className="font-semibold leading-tight">ReValue AI</h2>
              <p aria-live="polite" className="flex items-center gap-2 text-xs text-fg-muted">
                {voice.listening ? (
                  <>
                    <Wave bars={[50, 100, 70, 40]} height={12} />
                    กำลังฟังอยู่… พูดได้เลย
                  </>
                ) : busy ? (
                  "กำลังคิด…"
                ) : handsFree ? (
                  speaking ? "กำลังพูด… เดี๋ยวฟังต่อเอง" : "แฮนด์ฟรี: พูดได้เลย ไม่ต้องกดอะไร"
                ) : (
                  "พูดหรือพิมพ์ เพื่อหาของ ลงขาย หรือให้พาไปหน้าต่างๆ"
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleHandsFree}
              aria-pressed={handsFree}
              className={`min-h-11 rounded-full px-3 text-sm ${handsFree ? "bg-surface font-semibold text-fg" : "text-fg-muted hover:text-fg"}`}
            >
              {handsFree ? "แฮนด์ฟรี: เปิด" : "แฮนด์ฟรี"}
            </button>
            <button
              type="button"
              onClick={() => setMuted(!muted)}
              aria-pressed={muted}
              className="min-h-11 rounded-full px-3 text-sm text-fg-muted hover:text-fg"
            >
              {muted ? "เปิดเสียง" : "ปิดเสียง"}
            </button>
            <button type="button" onClick={close} aria-label="ปิดผู้ช่วย" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface">
              ✕
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
            {/* Glass-card listening view: a big wave and a stop button. */}
            {voice.listening && (
              <div className="flex flex-col items-center gap-4 py-4 text-center">
                <AiRing size={72} active />
                <p className="type-h3">กำลังฟังอยู่…</p>
                <Wave bars={[20, 35, 55, 40, 75, 60, 100, 70, 90, 50, 65, 35, 45, 25, 15]} height={48} />
                <button type="button" onClick={handsFree ? toggleHandsFree : voice.toggle} className="btn-outline min-h-11 gap-2 px-6 text-sm">
                  <span aria-hidden="true" className="h-3 w-3 rounded-[3px] bg-accent" />
                  {handsFree ? "หยุดแฮนด์ฟรี" : "หยุด"}
                </button>
              </div>
            )}
            {msgs.length === 0 && !voice.listening && (
              <p className="text-sm text-fg-muted">
                กดไมค์แล้วพูดได้เลย เช่น “อยากได้คีย์บอร์ดเกมมิ่ง งบไม่เกิน 1000” “อยากขายหูฟัง ใช้มาปีนึง อยากได้ 800” หรือ “พาไปหน้าลงขาย” กด “แฮนด์ฟรี” เพื่อคุยต่อเนื่องโดยไม่ต้องกดไมค์
              </p>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-right" : ""}>
                <p className={`inline-block max-w-[85%] rounded-2xl px-3 py-2 text-left text-sm ${m.role === "user" ? "bg-inverse text-on-inverse" : "bg-surface"}`}>
                  {m.content}
                </p>
                {m.results?.map((r) => (
                  <Link key={r.id} href={`/product/${r.id}`} className="mt-2 flex items-center gap-3 rounded-2xl bg-surface p-2 hover:bg-surface-strong">
                    {r.photoUrl && <img src={r.photoUrl} alt="" className="h-12 w-12 flex-none rounded-xl object-cover" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.title}</span>
                      <span className="text-sm">฿{formatBaht(r.price)} </span>
                      <span className={`text-xs tone-${r.badge.tone}`}>{r.badge.label}</span>
                    </span>
                  </Link>
                ))}
              </div>
            ))}
            {busy && <p className="text-sm text-fg-muted">กำลังคิด…</p>}
            {awaitingPhoto && (
              <label className="btn-solid w-full">
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => sendPhoto(e.target.files?.[0])} />
                📷 ถ่ายรูปหรือเลือกรูปสินค้า
              </label>
            )}
            <div ref={end} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
            className="flex items-center gap-2 border-t border-line p-3"
          >
            <label htmlFor="assistant-text" className="sr-only">
              พิมพ์ถึงผู้ช่วย
            </label>
            <input
              id="assistant-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={voice.listening ? "กำลังฟัง… พูดได้เลย" : "พิมพ์หรือกดไมค์"}
              className="field min-w-0 flex-1"
            />
            <button
              type="button"
              onClick={voice.toggle}
              disabled={busy}
              aria-label={voice.listening ? "หยุดฟัง" : "พูด"}
              aria-pressed={voice.listening}
              className="relative flex h-12 w-12 flex-none items-center justify-center rounded-full text-white disabled:opacity-50"
            >
              <AiRing size={48} active={voice.listening} className="absolute inset-0" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
