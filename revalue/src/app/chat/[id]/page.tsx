import { Suspense } from "react";
import ChatThread from "@/components/ChatThread";

export default function ChatThreadPage() {
  return (
    <Suspense fallback={<main className="min-h-[60vh]" />}>
      <ChatThread />
    </Suspense>
  );
}
