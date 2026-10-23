import { Suspense } from "react";
import ProductView from "@/components/ProductView";

export default function ProductPage() {
  return (
    <Suspense fallback={<main className="theme-light min-h-[60vh]" />}>
      <ProductView />
    </Suspense>
  );
}
