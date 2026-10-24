import type { Metadata } from "next";

// Staff-only page: its own tab title, and kept out of search engines. A template, so /admin/ai/manage keeps "· ReValue".
export const metadata: Metadata = { title: { default: "หัวหน้า AI", template: "%s · ReValue" }, robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
