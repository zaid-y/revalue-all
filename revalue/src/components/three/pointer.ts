"use client";

import { useEffect } from "react";

// Mouse position (-1..1) shared by both hero canvases. The front canvas ignores pointer
// events so the buttons under it stay clickable, so we listen on the window instead.
export const pointer = { x: 0, y: 0 };

export function useWindowPointer(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [enabled]);
}
