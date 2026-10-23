"use client";

import { useRouter } from "next/navigation";
import { useUser } from "@/lib/data";
import { toggleSaved, useSavedIds } from "@/lib/saved";
import { getSupabase } from "@/lib/supabase/client";

export default function SaveButton({ listingId, className = "" }: { listingId: string; className?: string }) {
  const { user } = useUser();
  const ids = useSavedIds(user?.id);
  const router = useRouter();
  if (!getSupabase()) return null;
  const on = ids.has(listingId);

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "เลิกบันทึก" : "บันทึกไว้ดูทีหลัง"}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        try {
          await toggleSaved(listingId);
        } catch (err) {
          alert((err as Error).message);
        }
      }}
      className={`flex h-11 w-11 items-center justify-center rounded-full bg-page/90 text-fg shadow-[0_1px_4px_rgba(0,0,0,0.12)] backdrop-blur-md transition hover:bg-page ${className}`}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" />
      </svg>
    </button>
  );
}
