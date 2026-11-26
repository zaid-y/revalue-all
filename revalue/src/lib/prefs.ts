"use client";

import { useSyncExternalStore } from "react";
import { REDUCE_3D_KEY, THEME_KEY } from "./themeBoot";

// Device-only display preferences (localStorage). They don't need to follow the user
// across devices: a slow phone may want 3D off while a PC keeps it on.
const EVENT = "revalue:prefs";

function read(): boolean {
  try {
    return window.localStorage.getItem(REDUCE_3D_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useReduce3D(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function setReduce3D(on: boolean) {
  try {
    if (on) window.localStorage.setItem(REDUCE_3D_KEY, "1");
    else window.localStorage.removeItem(REDUCE_3D_KEY);
  } catch {
    // Storage blocked (private mode): the choice lasts only for this page view.
  }
  // globals.css stops every animation under html[data-motion="off"].
  if (on) document.documentElement.dataset.motion = "off";
  else delete document.documentElement.dataset.motion;
  window.dispatchEvent(new Event(EVENT));
}

// ─── Theme: light, dark (night) or follow the device ───────────────────────

export type ThemeChoice = "system" | "light" | "dark";

function readTheme(): ThemeChoice {
  try {
    const t = window.localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, readTheme, () => "system");
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage blocked: the theme still changes for this page view.
  }
  if (choice === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  window.dispatchEvent(new Event(EVENT));
}

function subscribeScheme(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  const off = subscribe(cb);
  return () => {
    mq.removeEventListener("change", cb);
    off();
  };
}

// Whether the page is dark right now (the person's pick, or the device setting).
export function useIsDark(): boolean {
  return useSyncExternalStore(
    subscribeScheme,
    () => {
      const t = readTheme();
      return t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    },
    () => false,
  );
}

// ─── Chat sound: on unless the person turns it off ──────────────────────────

const CHAT_SOUND_KEY = "revalue.chatSound";

export function chatSoundOn(): boolean {
  try {
    return window.localStorage.getItem(CHAT_SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function useChatSound(): boolean {
  return useSyncExternalStore(subscribe, chatSoundOn, () => true);
}

export function setChatSound(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(CHAT_SOUND_KEY);
    else window.localStorage.setItem(CHAT_SOUND_KEY, "off");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

// ─── Language: Thai (the site's own text) or English ───────────────────────

export type Lang = "th" | "en";
const LANG_KEY = "revalue.lang";

export function currentLang(): Lang {
  try {
    return window.localStorage.getItem(LANG_KEY) === "en" ? "en" : "th";
  } catch {
    return "th";
  }
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, currentLang, () => "th");
}

// Reloads so the page comes back in the chosen language from the start (Thai is the source text).
export function setLang(lang: Lang) {
  try {
    if (lang === "en") window.localStorage.setItem(LANG_KEY, "en");
    else window.localStorage.removeItem(LANG_KEY);
  } catch {
    return; // storage blocked: the choice couldn't be kept, so stay as is
  }
  window.location.reload();
}
