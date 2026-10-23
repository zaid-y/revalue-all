import { Suspense } from "react";
import ShopView from "@/components/ShopView";

export default function ShopPage() {
  return (
    <Suspense fallback={<main className="min-h-[60vh]" />}>
      <ShopView />
    </Suspense>
  );
}
