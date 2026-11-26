export const metadata = { title: "เกี่ยวกับเว็บนี้" };

// The team's pitch site (revalue-pitch/, deployed on its own). Redeploying it updates this page.
const PITCH_URL = "https://revalue-pitch.vercel.app";

export default function AboutPage() {
  return (
    <main className="flex flex-col">
      <h1 className="sr-only">เกี่ยวกับเว็บนี้</h1>
      {/* Fills the screen between the site header (113px on phones, 65px from md) and the 64px phone tab bar;
          the pitch scrolls inside its own frame. */}
      <iframe
        src={PITCH_URL}
        title="ReValue: เรื่องราวและแนวคิดของเว็บนี้"
        className="h-[calc(100dvh-177px-env(safe-area-inset-bottom))] w-full border-0 md:h-[calc(100dvh-65px)]"
      />
      <a href={PITCH_URL} target="_blank" rel="noopener" className="page-width inline-flex min-h-11 items-center py-2 text-sm text-fg-muted underline underline-offset-2 hover:text-fg">
        เปิดแบบเต็มจอ
      </a>
    </main>
  );
}
