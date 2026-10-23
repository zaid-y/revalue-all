import type { Metadata } from "next";
import { Anton, Inter, Noto_Sans_Thai } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import BottomNav from "@/components/BottomNav";
import Header from "@/components/Header";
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
    <html lang="th" className={`${inter.variable} ${notoThai.variable} ${anton.variable}`}>
      <body>
        <Header />
        {children}
        <footer className="border-t border-line">
          {/* Extra bottom padding on phones so the tab bar never covers the footer. */}
          <div className="page-width flex flex-wrap justify-between gap-x-6 gap-y-2 pt-6 pb-28 text-sm text-fg-muted md:pb-6">
            <span>© 2026 ReValue</span>
            <span className="flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-fg md:min-h-6">ข้อตกลงและนโยบายคืนเงิน</Link>
              <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-fg md:min-h-6">ความเป็นส่วนตัว</Link>
              <span className="inline-flex min-h-11 items-center md:min-h-6">ติดต่อ [อีเมลทีม]</span>
            </span>
          </div>
        </footer>
        <Suspense fallback={null}>
          <BottomNav />
        </Suspense>
      </body>
    </html>
  );
}
