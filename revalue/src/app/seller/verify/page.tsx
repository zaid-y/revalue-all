"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { submitKyc, useActor, useCommunity, useVerified } from "@/lib/community";
import { checkKyc, digits, formatThaiId, maskThaiId, type KycInput } from "@/lib/sellerRules";
import Breadcrumb from "@/components/Breadcrumb";
import { MockNote, PhotoPicker, day } from "@/components/CommunityParts";
import { nameInput } from "@/lib/inputRules";

function Done({ title, children, href, cta }: { title: string; children: React.ReactNode; href: string; cta: string }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-line p-8">
      <h2 className="type-h2">{title}</h2>
      <div className="text-fg-muted">{children}</div>
      <Link href={href} className="btn-solid">
        {cta}
      </Link>
    </div>
  );
}

// ThaiD (the government's digital ID app) stays hidden until the backend and the DOPA approval
// are ready (see IDENTITY.md); the team turns it on with NEXT_PUBLIC_THAID_ENABLED=1.
const THAID_ON = process.env.NEXT_PUBLIC_THAID_ENABLED === "1";
const THAID_RESULT: Record<string, string> = {
  failed: "ยืนยันด้วย ThaiD ไม่สำเร็จ ลองใหม่ หรือส่งรูปบัตรให้ทีมงานตรวจแทน",
  cancelled: "ยกเลิกการยืนยันด้วย ThaiD แล้ว เลือกวิธีใหม่ได้เลย",
  mismatch: "ข้อมูลจาก ThaiD ใช้กับบัญชีนี้ไม่ได้ ติดต่อทีมงาน หรือส่งรูปบัตรให้ตรวจแทน",
};

function ThaidChoice({ result }: { result: string | null }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line-strong p-6">
      <div className="flex flex-col gap-1">
        <h2 className="type-h3">ยืนยันด้วยแอป ThaiD <span className="tone-fair text-sm font-semibold">แนะนำ · เร็วที่สุด</span></h2>
        <p className="text-sm text-fg-muted">ยืนยันกับข้อมูลทะเบียนราษฎร์โดยตรง ไม่ต้องถ่ายรูปบัตร และไม่ต้องรอทีมงานตรวจ</p>
      </div>
      {result && THAID_RESULT[result] && (
        <p role="alert" className="tone-warn text-sm font-medium">
          {THAID_RESULT[result]}
        </p>
      )}
      {/* A full page load: the server sends the person to ThaiD and back to this page. */}
      <a href="/api/kyc/thaid/start" className="btn-solid self-start">
        ยืนยันด้วย ThaiD
      </a>
      <p className="text-sm text-fg-muted">ไม่มีแอป ThaiD หรือไม่ใช่สัญชาติไทย? ส่งรูปบัตรให้ทีมงานตรวจด้านล่างได้</p>
    </div>
  );
}

// The four steps, and which form fields each one checks before moving on.
const STEPS: { label: string; fields: (keyof KycInput)[] }[] = [
  { label: "ข้อมูลบัตร", fields: ["fullName", "idNumber"] },
  { label: "รูปหน้าบัตร", fields: ["idPhoto"] },
  { label: "เซลฟี่คู่บัตร", fields: ["selfie"] },
  { label: "ตรวจและส่ง", fields: ["consent"] },
];

// 1 — 2 — 3 — 4 across the top. Finished steps can be clicked to go back and fix them.
function Stepper({ step, reached, go }: { step: number; reached: number; go: (i: number) => void }) {
  return (
    <ol aria-label="ขั้นตอนยืนยันตัวตน" className="flex items-center">
      {STEPS.map((s, i) => {
        const done = i < step;
        const current = i === step;
        const canGo = i <= reached && !current;
        const dot = (
          <>
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 flex-none items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                current ? "border-[3px] border-accent text-fg" : done ? "bg-inverse text-on-inverse" : "border border-line-strong text-fg-muted"
              }`}
            >
              {done ? "✓" : i + 1}
            </span>
            <span className={`text-sm whitespace-nowrap ${current ? "font-semibold" : "text-fg-muted"} ${current ? "" : "hidden sm:inline"}`}>
              {s.label}
              <span className="sr-only">{done ? " (เสร็จแล้ว)" : current ? " (ขั้นตอนปัจจุบัน)" : ""}</span>
            </span>
          </>
        );
        return (
          <li key={s.label} aria-current={current ? "step" : undefined} className={`flex items-center ${i < STEPS.length - 1 ? "flex-1" : ""}`}>
            {canGo ? (
              <button type="button" onClick={() => go(i)} className="flex min-h-11 items-center gap-2 rounded-full pr-2 hover:underline">
                {dot}
              </button>
            ) : (
              <span className="flex min-h-11 items-center gap-2 pr-2">{dot}</span>
            )}
            {i < STEPS.length - 1 && <span aria-hidden="true" className={`mx-2 h-px min-w-4 flex-1 ${done ? "bg-fg" : "bg-line-strong"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

function Tips({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2 rounded-xl bg-page p-4 text-sm">
      {items.map((t) => (
        <li key={t} className="flex gap-2">
          <span aria-hidden="true" className="tone-fair font-bold">
            ✓
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

export default function VerifyPage() {
  const { actor, ready } = useActor();
  const store = useCommunity();
  const { verified, request } = useVerified(actor?.id);
  const [form, setForm] = useState<KycInput>({ fullName: "", idNumber: "", idPhoto: null, selfie: null, consent: false });
  const [errors, setErrors] = useState<ReturnType<typeof checkKyc>>({});
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0); // furthest step opened, so the stepper can jump back
  const [again, setAgain] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const [thaidResult, setThaidResult] = useState<string | null>(null);
  // Coming back from ThaiD: ?thaid=failed|cancelled|mismatch (success shows up as "verified").
  useEffect(() => {
    if (!THAID_ON) return;
    const r = new URLSearchParams(window.location.search).get("thaid");
    if (r) queueMicrotask(() => setThaidResult(r));
  }, []);
  const id = useId();
  const set = <K extends keyof KycInput>(k: K, v: KycInput[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  // After moving between steps, put keyboard and screen-reader focus on the new step's heading.
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus();
  }, [step]);

  const go = (i: number) => {
    moved.current = true;
    setProblem(null);
    setStep(i);
    setReached((r) => Math.max(r, i));
  };

  // Check only this step's fields; show the first problem and stay.
  const stepErrors = (i: number) => {
    const all = checkKyc(form);
    return Object.fromEntries(STEPS[i].fields.filter((f) => all[f]).map((f) => [f, all[f]])) as ReturnType<typeof checkKyc>;
  };
  const next = () => {
    const e = stepErrors(step);
    setErrors(e);
    if (Object.keys(e).length) {
      setTimeout(() => card.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    go(step + 1);
  };

  const send = async () => {
    if (!actor || sending) return;
    const all = checkKyc(form);
    setErrors(all);
    const firstBad = STEPS.findIndex((s) => s.fields.some((f) => all[f]));
    if (firstBad >= 0) {
      if (firstBad !== step) go(firstBad);
      else setTimeout(() => card.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSending(true);
    setProblem(null);
    try {
      await submitKyc({
        userId: actor.id,
        displayName: actor.name,
        fullName: form.fullName.trim(),
        idMasked: maskThaiId(form.idNumber),
        idPhoto: form.idPhoto!,
        selfie: form.selfie!,
      });
      setAgain(false);
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  let body: React.ReactNode;
  if (!ready || !store.ready) body = <div className="min-h-40" />;
  else if (!actor)
    body = (
      <Done title="เข้าสู่ระบบก่อน" href="/login?next=/seller/verify" cta="เข้าสู่ระบบ">
        ยืนยันตัวตนได้หลังเข้าสู่ระบบ
      </Done>
    );
  else if (verified)
    body = (
      <Done title="ยืนยันตัวตนแล้ว" href={`/shop/${actor.id}`} cta="ดูหน้าร้านของคุณ">
        ผู้ซื้อจะเห็นป้าย “ยืนยันตัวตนแล้ว” บนประกาศและหน้าร้านของคุณ
      </Done>
    );
  else if (request?.status === "pending")
    body = (
      <Done title="ส่งเอกสารแล้ว · รอตรวจ" href="/seller" cta="กลับไปที่ร้านของฉัน">
        ส่งเมื่อ {day(request.createdAt)} ทีมงานตรวจภายใน 1 วันทำการ
      </Done>
    );
  else if (request?.status === "rejected" && !again)
    body = (
      <div className="flex flex-col items-start gap-4 rounded-2xl border border-tone-warn p-8">
        <h2 className="type-h2 tone-warn">ยืนยันตัวตนไม่ผ่าน</h2>
        <p>เหตุผล: {request.reason ?? "เอกสารไม่ชัด"}</p>
        <button type="button" className="btn-solid" onClick={() => setAgain(true)}>
          ส่งเอกสารใหม่
        </button>
      </div>
    );
  else {
    const last = step === STEPS.length - 1;
    body = (
      <div className="flex flex-col gap-6">
        {THAID_ON && step === 0 && (
          <>
            <ThaidChoice result={thaidResult} />
            <p className="type-h3">หรือส่งรูปบัตรให้ทีมงานตรวจ</p>
          </>
        )}
        <Stepper step={step} reached={reached} go={go} />

        <div ref={card} className="flex flex-col gap-6 rounded-2xl border border-line bg-surface p-6 md:p-8">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-fg-muted">
              ขั้นที่ {step + 1} จาก {STEPS.length}
            </p>
            <h2 ref={heading} tabIndex={-1} className="type-h2 outline-none">
              {["กรอกข้อมูลตามบัตรประชาชน", "ถ่ายรูปหน้าบัตรประชาชน", "ถ่ายเซลฟี่คู่กับบัตร", "ตรวจข้อมูลแล้วส่ง"][step]}
            </h2>
          </div>

          {step === 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <label htmlFor={`${id}-n`} className="font-semibold">
                  ชื่อ-นามสกุล
                </label>
                <input
                  id={`${id}-n`}
                  className="field"
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(e) => set("fullName", nameInput(e.target.value))}
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={`${id}-nh${errors.fullName ? ` ${id}-ne` : ""}`}
                  placeholder="เช่น สมชาย ใจดี"
                />
                <p id={`${id}-nh`} className="text-sm text-fg-muted">
                  สะกดให้ตรงกับบัตร
                </p>
                {errors.fullName && (
                  <p id={`${id}-ne`} className="tone-warn text-sm font-medium">
                    {errors.fullName}
                  </p>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <label htmlFor={`${id}-i`} className="font-semibold">
                  เลขบัตรประชาชน
                </label>
                <input
                  id={`${id}-i`}
                  className="field tabular-nums"
                  inputMode="numeric"
                  autoComplete="off"
                  value={formatThaiId(form.idNumber)}
                  onChange={(e) => set("idNumber", digits(e.target.value).slice(0, 13))}
                  aria-invalid={Boolean(errors.idNumber)}
                  aria-describedby={`${id}-ih${errors.idNumber ? ` ${id}-ie` : ""}`}
                  placeholder="x-xxxx-xxxxx-xx-x"
                />
                <p id={`${id}-ih`} className="text-sm text-fg-muted">
                  ทีมงานเห็นแค่ 3 หลักท้าย ผู้ซื้อไม่เห็น
                </p>
                {errors.idNumber && (
                  <p id={`${id}-ie`} className="tone-warn text-sm font-medium">
                    {errors.idNumber}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
              <PhotoPicker label="รูปหน้าบัตร" value={form.idPhoto} onChange={(v) => set("idPhoto", v)} error={errors.idPhoto} capture="environment" />
              <Tips items={["เห็นบัตรทั้งใบ ตัวหนังสืออ่านออก", "ไม่มีแสงสะท้อน ไม่เบลอ", "ใช้ด้านหน้าเท่านั้น เราไม่ขอด้านหลังบัตร", "ปิดช่องศาสนาได้ถ้าไม่ต้องการให้เห็น"]} />
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
              <PhotoPicker label="เซลฟี่คู่กับบัตร" value={form.selfie} onChange={(v) => set("selfie", v)} error={errors.selfie} capture="user" />
              <Tips items={["ถือบัตรไว้ข้างหน้า ใต้คาง", "เห็นหน้าคุณและบัตรชัดในรูปเดียว", "ไม่ใส่หมวก แว่นดำ หรือหน้ากาก", "ถ่ายในที่สว่าง"]} />
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-6">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-fg-muted">ชื่อ-นามสกุล</dt>
                  <dd className="font-semibold">{form.fullName.trim()}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-fg-muted">เลขบัตรประชาชน</dt>
                  <dd className="font-semibold tabular-nums">{maskThaiId(form.idNumber)}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-4">
                {[
                  { src: form.idPhoto, label: "รูปหน้าบัตร", to: 1 },
                  { src: form.selfie, label: "เซลฟี่คู่บัตร", to: 2 },
                ].map((p) => (
                  <figure key={p.label} className="flex flex-col gap-2">
                    {p.src && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.src} alt={p.label} className="h-28 w-28 rounded-xl border border-line object-cover" />
                    )}
                    <figcaption className="flex items-center gap-2 text-sm">
                      {p.label}
                      <button type="button" onClick={() => go(p.to)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
                        แก้ไข
                      </button>
                    </figcaption>
                  </figure>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <label className="flex items-start gap-4">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 flex-none accent-[var(--fg)]"
                    checked={form.consent}
                    onChange={(e) => set("consent", e.target.checked)}
                    aria-invalid={Boolean(errors.consent)}
                    aria-describedby={errors.consent ? `${id}-ce` : undefined}
                  />
                  <span>
                    ยินยอมให้ ReValue ใช้ข้อมูลและรูปนี้เพื่อยืนยันตัวตนผู้ขายเท่านั้น ตาม{" "}
                    <Link href="/privacy" className="underline underline-offset-2">
                      นโยบายความเป็นส่วนตัว
                    </Link>
                  </span>
                </label>
                {errors.consent && (
                  <p id={`${id}-ce`} className="tone-warn text-sm font-medium">
                    {errors.consent}
                  </p>
                )}
              </div>
              {problem && (
                <p role="alert" className="tone-warn text-sm">
                  {problem}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
            {step > 0 ? (
              <button type="button" className="btn-outline" onClick={() => go(step - 1)} disabled={sending}>
                ย้อนกลับ
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="btn-solid min-w-40" onClick={last ? send : next} disabled={sending}>
              {last ? (sending ? "กำลังส่ง…" : "ส่งเอกสารให้ตรวจ") : "ถัดไป"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="page-width flex flex-col gap-6 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "ร้านของฉัน", href: "/seller" }, { label: "ยืนยันตัวตน" }]} />
        <h1 className="type-h1">ยืนยันตัวตนผู้ขาย</h1>
        <p className="max-w-[640px] text-fg-muted">4 ขั้น ใช้เวลาประมาณ 2 นาที ยืนยันครั้งเดียวแล้วลงขายและเปิดหน้าร้านได้</p>
      </div>
      <div className="grid-12 items-start gap-y-6">
        <div className="col-span-full flex min-w-0 flex-col lg:col-span-8">{body}</div>
        <aside className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-4">
          <div className="flex flex-col gap-2 rounded-2xl bg-surface p-6 text-sm">
            <h2 className="type-h3">ได้อะไรเมื่อยืนยันแล้ว</h2>
            <ul className="list-disc space-y-1 pl-6">
              <li>ลงขายสินค้าได้</li>
              <li>หน้าร้านส่วนตัว รวมของทุกชิ้นของคุณ</li>
              <li>ป้าย “ยืนยันตัวตนแล้ว” บนประกาศ</li>
              <li>รีวิวและคะแนนจากผู้ซื้อ</li>
            </ul>
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-line p-6 text-sm">
            <h2 className="type-h3">ข้อมูลของคุณ</h2>
            <p className="text-fg-muted">ใช้เพื่อยืนยันตัวตนเท่านั้น เจ้าหน้าที่ที่ตรวจเท่านั้นที่เห็นรูป ผู้ซื้อไม่เห็นเลขบัตรหรือรูปบัตร</p>
          </div>
          <MockNote>ระยะทดสอบ: รูปบัตรเก็บในเบราว์เซอร์นี้เท่านั้น ระบบจริงต้องเก็บแบบเข้ารหัส และลบเมื่อตรวจเสร็จ</MockNote>
        </aside>
      </div>
    </main>
  );
}
