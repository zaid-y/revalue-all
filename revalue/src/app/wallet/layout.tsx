import type { Metadata } from "next";

// A plain string title here would drop the site-wide "· ReValue" suffix from the top-up and
// withdraw pages below, so pass the template on.
export const metadata: Metadata = { title: { default: "กระเป๋าคอยน์", template: "%s · ReValue" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
