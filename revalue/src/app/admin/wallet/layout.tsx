import type { Metadata } from "next";

// Staff-only page: its own tab title, and kept out of search engines.
export const metadata: Metadata = { title: "คำขอเติม-ถอนคอยน์", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
