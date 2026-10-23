import type { Metadata } from "next";

// The page is a client component, so its tab title lives here.
export const metadata: Metadata = { title: "ร้านค้า" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
