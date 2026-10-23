"use client";

import { useSyncExternalStore } from "react";
import { useReduce3D } from "./prefs";

function mediaStore(query: string) {
  return {
    subscribe(cb: () => void) {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    get: () => window.matchMedia(query).matches,
  };
}

const reduced = mediaStore("(prefers-reduced-motion: reduce)");
const coarse = mediaStore("(pointer: coarse)");
const narrow = mediaStore("(max-width: 720px)");

// Respect the OS "reduce motion" setting and the in-app "reduce 3D" setting,
// and tone 3D down on touch and small screens.
export function useMotionPrefs() {
  const osReduce = useSyncExternalStore(reduced.subscribe, reduced.get, () => false);
  const appReduce = useReduce3D();
  const reduceMotion = osReduce || appReduce;
  const touch = useSyncExternalStore(coarse.subscribe, coarse.get, () => false);
  const small = useSyncExternalStore(narrow.subscribe, narrow.get, () => false);
  return { reduceMotion, touch, small };
}
