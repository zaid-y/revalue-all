import type { Metadata } from "next";
import { Kanit, Sarabun } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import BottomNav from "@/components/BottomNav";
import Header from "@/components/Header";
import "./globals.css";

const kanit = Kanit({
  variable: "--font-kanit",
  subsets: ["thai", "latin"],
  weight: ["400", "600", "700", "800"],
});

const sarabun = Sarabun({
  variable: "--font-sarabun",
  subsets: ["thai", "latin"],
  weight: ["400", "600"],
});

export const metadata: Metadata = {
  title: "ReValue · ซื้อขายของมือสอง ด้วยราคาที่ขายได้จริง",
  description:
    "แพลตฟอร์มซื้อขายของมือสอง ถ่ายรูปเดียว AI ตั้งราคาและเขียนประกาศให้ จ่ายเงินผ่านระบบกักเงิน",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${kanit.variable} ${sarabun.variable}`}>
      <body>
        <Header />
        {children}
        <footer className="border-t border-white/15">
          {/* Extra bottom padding on phones so the tab bar never covers the footer. */}
          <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-3 px-[clamp(12px,3vw,32px)] pt-5 pb-28 text-sm text-muted md:pb-5">
            <span>© 2026 ReValue</span>
            <span className="flex flex-wrap gap-3">
              <Link href="/terms" className="hover:text-white">ข้อตกลงและนโยบายคืนเงิน</Link>
              <Link href="/privacy" className="hover:text-white">ความเป็นส่วนตัว</Link>
              <span>ติดต่อ [อีเมลทีม]</span>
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
