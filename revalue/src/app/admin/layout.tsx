import type { Metadata } from "next";

// Staff area: kept out of search engines. A template, so every admin page keeps "· ReValue".
export const metadata: Metadata = { title: { default: "ผู้ดูแลระบบ", template: "%s · ReValue" }, robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
