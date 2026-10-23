import type { Metadata } from "next";

// Client pages below, so the tab titles live here. A template, so /seller/verify keeps "· ReValue".
export const metadata: Metadata = { title: { default: "ร้านของฉัน", template: "%s · ReValue" }, robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
