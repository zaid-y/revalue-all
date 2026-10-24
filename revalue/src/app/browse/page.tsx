import { Suspense } from "react";
import BrowseContent from "@/components/BrowseContent";

export const metadata = { title: "เลือกซื้อสินค้า" };

// Opened from the main menu: one group, category or example search on its own page.
export default function BrowsePage() {
  return (
    <main className="page-width pt-8 pb-16">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <BrowseContent />
      </Suspense>
    </main>
  );
}
