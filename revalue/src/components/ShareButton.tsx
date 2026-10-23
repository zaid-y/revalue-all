"use client";

import { useState } from "react";

// Phone: opens the system share sheet (LINE, Messenger…). PC: copies the link.
export default function ShareButton({ title, className = "btn-outline" }: { title: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const url = window.location.href;
        if (navigator.share) {
          try {
            await navigator.share({ title: `${title} · ReValue`, url });
          } catch {
            // The user closed the share sheet; nothing to do.
          }
          return;
        }
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("คัดลอกลิงก์นี้", url);
        }
      }}
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      <span aria-live="polite">{copied ? "คัดลอกลิงก์แล้ว" : "แชร์"}</span>
    </button>
  );
}
