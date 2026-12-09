import type { Metadata } from "next";
import { Anton, Inter, Noto_Sans_Thai } from "next/font/google";
import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import BackToTop from "@/components/BackToTop";
import BottomNav from "@/components/BottomNav";
import VoiceAssistant from "@/components/VoiceAssistant";
import ChatSound from "@/components/ChatSound";
import Header from "@/components/Header";
import PageTour from "@/components/PageTour";
import Translator from "@/components/Translator";
import { THEME_BOOT } from "@/lib/themeBoot";
import "./globals.css";

// Inter for Latin text, Noto Sans Thai for Thai.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const notoThai = Noto_Sans_Thai({
  variable: "--font-noto-thai",
  subsets: ["thai"],
});

// Tall condensed display face for the giant "REVALUE" on the home hero.
const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  // Pages set a short title (e.g. "ลงขาย"); the template adds "· ReValue" so browser tabs are easy to tell apart.
  title: {
    default: "ReValue · ซื้อขายของมือสอง ด้วยราคาที่ขายได้จริง",
    template: "%s · ReValue",
  },
  description:
    "แพลตฟอร์มซื้อขายของมือสอง ถ่ายรูปเดียว AI ตั้งราคาและเขียนประกาศให้ จ่ายเงินผ่านระบบกักเงิน",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script below may set data-theme before React loads, so the attribute can differ.
    <html lang="th" className={`${inter.variable} ${notoThai.variable} ${anton.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="flex flex-col">
        {/* Column layout: the footer (mt-auto) sits at the bottom of short pages instead of mid-screen. */}
        <Header />
        {/* Pages cross-fade on navigation; the header, footer and tab bar stay put. */}
        <ViewTransition>{children}</ViewTransition>
        <footer className="mt-auto border-t border-line">
          <div className="page-width flex flex-wrap justify-between gap-x-6 gap-y-2 py-6 text-sm text-fg-muted">
            <span className="flex flex-wrap items-center gap-x-2">
              <span>© 2026 ReValue ·</span>
              <span>สร้างโดย เซด ดอรอมาน (Zaid)</span>
              <a href="https://github.com/zaid-y" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-fg md:min-h-6">
                github.com/zaid-y
              </a>
            </span>
            <span className="flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/about" className="inline-flex min-h-11 items-center hover:text-fg md:min-h-6">เกี่ยวกับเว็บนี้</Link>
              <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-fg md:min-h-6">ข้อตกลงและนโยบายคืนเงิน</Link>
              <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-fg md:min-h-6">ความเป็นส่วนตัว</Link>
            </span>
          </div>
          {/* Phones: room for the fixed tab bar, so it never covers the footer. */}
          <div aria-hidden="true" className="h-[calc(80px+env(safe-area-inset-bottom))] md:hidden" />
        </footer>
        <Suspense fallback={null}>
          <BottomNav />
          <VoiceAssistant />
          <PageTour />
          <BackToTop />
          <ChatSound />
        </Suspense>
        <Translator />
      </body>
    </html>
  );
}
