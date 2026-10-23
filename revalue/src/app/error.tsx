"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

// Shown when a page crashes while rendering. retry() re-fetches and re-renders that part of the page.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="page-width flex min-h-[60vh] flex-col items-center justify-center gap-4 py-16 text-center">
      <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-full bg-surface">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l10 18H2z" />
          <path d="M12 10v4M12 17.5v.5" />
        </svg>
      </span>
      <h1 className="text-2xl font-semibold md:text-3xl">มีบางอย่างผิดพลาด</h1>
      <p className="max-w-[480px] text-fg-muted">หน้านี้โหลดไม่สำเร็จ อาจเป็นเพราะอินเทอร์เน็ตหรือระบบขัดข้องชั่วคราว ลองอีกครั้งได้เลย</p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <button type="button" onClick={() => retry()} className="btn-solid">
          ลองอีกครั้ง
        </button>
        <Link href="/" className="btn-outline">
          กลับหน้าแรก
        </Link>
      </div>
    </main>
  );
}
