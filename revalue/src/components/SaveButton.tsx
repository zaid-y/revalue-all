"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useUser } from "@/lib/data";
import { toggleSaved, useSavedIds } from "@/lib/saved";
import { getSupabase } from "@/lib/supabase/client";

// "icon": round heart button on cards. "pill": full-width outline button with text, like Nike's "รายการโปรด ♡".
export default function SaveButton({
  listingId,
  className = "",
  variant = "icon",
}: {
  listingId: string;
  className?: string;
  variant?: "icon" | "pill";
}) {
  const { user } = useUser();
  const ids = useSavedIds(user?.id);
  const router = useRouter();
  const [pops, setPops] = useState(0); // counts saves made here, so the pop plays on a tap, not on page load
  if (!getSupabase()) return null;
  const on = ids.has(listingId);

  const look =
    variant === "pill"
      ? "btn-outline gap-2"
      : "flex h-11 w-11 items-center justify-center rounded-full bg-page/90 text-fg shadow-[0_1px_4px_rgba(0,0,0,0.12)] backdrop-blur-md transition hover:bg-page";

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={variant === "icon" ? (on ? "เลิกบันทึก" : "บันทึกไว้ดูทีหลัง") : undefined}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        try {
          await toggleSaved(listingId);
          if (!on) setPops((n) => n + 1);
        } catch (err) {
          alert((err as Error).message);
        }
      }}
      className={`${look} ${className}`}
    >
      {variant === "pill" && <span>{on ? "บันทึกแล้ว" : "บันทึกไว้"}</span>}
      {/* A new key each save replays the pop. */}
      <svg key={pops} className={on && pops ? "heart-pop" : undefined} aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" />
      </svg>
    </button>
  );
}
