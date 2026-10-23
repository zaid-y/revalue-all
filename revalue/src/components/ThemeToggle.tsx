"use client";

import { setThemeChoice, useIsDark } from "@/lib/prefs";

// Night mode on/off in the header. Settings › การแสดงผล also offers "follow this device".
export default function ThemeToggle() {
  const dark = useIsDark();
  return (
    <button
      type="button"
      aria-pressed={dark}
      aria-label="โหมดกลางคืน"
      title={dark ? "ปิดโหมดกลางคืน" : "เปิดโหมดกลางคืน"}
      onClick={() => setThemeChoice(dark ? "light" : "dark")}
      className="flex h-11 w-11 flex-none items-center justify-center rounded-full hover:bg-surface"
    >
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {dark ? (
          // Sun: tap to go back to the light theme.
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          // Moon: tap for the night theme.
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        )}
      </svg>
    </button>
  );
}
