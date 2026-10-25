"use client";

import { useEffect, useRef } from "react";
import { useActor, useCommunity } from "@/lib/community";
import { chatSoundOn } from "@/lib/prefs";

const SRC = "/sounds/chat-message.mp3";
const LAST_KEY = "revalue.chatSoundLast";
const FRESH_MS = 2 * 60 * 1000;

// Plays the chat chime when a message from someone else arrives, on any page.
// Messages already there when the page loads stay quiet; so do the person's own messages.
export default function ChatSound() {
  const { actor } = useActor();
  const { threads, ready } = useCommunity();
  const known = useRef<{ who: string; keys: Set<string> } | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!actor || !ready) return;
    const incoming = threads
      .filter((t) => t.buyerId === actor.id || t.sellerId === actor.id)
      .flatMap((t) => t.messages.filter((m) => m.from !== actor.id).map((m) => ({ key: `${t.id}:${m.id}`, at: Date.parse(m.at) || 0 })));

    // First look for this person: remember what is already there, play nothing.
    if (known.current?.who !== actor.id) {
      known.current = { who: actor.id, keys: new Set(incoming.map((m) => m.key)) };
      return;
    }
    const seen = known.current.keys;
    const fresh = incoming.filter((m) => !seen.has(m.key));
    fresh.forEach((m) => seen.add(m.key));
    const newest = fresh.filter((m) => Date.now() - m.at < FRESH_MS).sort((a, b) => b.at - a.at)[0];
    if (!newest || !chatSoundOn()) return;

    // With the site open in several tabs, only the first tab to notice plays it.
    try {
      if (localStorage.getItem(LAST_KEY) === newest.key) return;
      localStorage.setItem(LAST_KEY, newest.key);
    } catch {}

    audio.current ??= new Audio(SRC);
    audio.current.volume = 0.6;
    audio.current.currentTime = 0;
    // Browsers block sound until the person has clicked or typed on the page; stay quiet then.
    audio.current.play().catch(() => {});
  }, [actor, threads, ready]);

  return null;
}
