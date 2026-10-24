import type { Metadata } from "next";

// Head-admin page: its own tab title.
export const metadata: Metadata = { title: "ลูกค้า" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
