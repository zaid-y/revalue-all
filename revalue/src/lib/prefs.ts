"use client";

import { useSyncExternalStore } from "react";

// Device-only display preferences (localStorage). They don't need to follow the user
// across devices: a slow phone may want 3D off while a PC keeps it on.
const REDUCE_3D_KEY = "revalue.reduce3d";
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
  window.dispatchEvent(new Event(EVENT));
}
