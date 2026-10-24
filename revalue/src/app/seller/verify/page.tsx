"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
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

export default function VerifyPage() {
  const { actor, ready } = useActor();
  const store = useCommunity();
  const { verified, request } = useVerified(actor?.id);
  const [form, setForm] = useState<KycInput>({ fullName: "", idNumber: "", idPhoto: null, selfie: null, consent: false });
  const [errors, setErrors] = useState<ReturnType<typeof checkKyc>>({});
  const [again, setAgain] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const id = useId();
  const set = <K extends keyof KycInput>(k: K, v: KycInput[K]) => setForm((f) => ({ ...f, [k]: v }));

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
        ส่งเมื่อ {day(request.createdAt)} ทีมงานตรวจภายใน 1 วันทำการ ระหว่างนี้ลงขายได้ตามปกติ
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
  else
    body = (
      <form
        ref={ref}
        noValidate
        className="flex flex-col gap-8"
        onSubmit={async (e) => {
          e.preventDefault();
          const next = checkKyc(form);
          setErrors(next);
          if (Object.keys(next).length) {
            setTimeout(() => ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
            return;
          }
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
          }
        }}
      >
        <section className="flex flex-col gap-4">
          <h2 className="type-h2">1. ข้อมูลตามบัตรประชาชน</h2>
          <div className="flex flex-col gap-2">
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
              aria-describedby={errors.fullName ? `${id}-ne` : undefined}
            />
            {errors.fullName && (
              <p id={`${id}-ne`} className="tone-warn text-sm font-medium">
                {errors.fullName}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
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
              ทีมงานเห็นแค่ 3 หลักท้าย เลขเต็มไม่แสดงต่อผู้ซื้อ
            </p>
            {errors.idNumber && (
              <p id={`${id}-ie`} className="tone-warn text-sm font-medium">
                {errors.idNumber}
              </p>
            )}
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="type-h2">2. รูปถ่าย</h2>
          <PhotoPicker label="หน้าบัตรประชาชน" hint="ถ่ายให้เห็นทั้งใบ ตัวหนังสืออ่านออก ไม่มีแสงสะท้อน" value={form.idPhoto} onChange={(v) => set("idPhoto", v)} error={errors.idPhoto} capture="environment" />
          <PhotoPicker label="เซลฟี่คู่กับบัตร" hint="ถือบัตรไว้ข้างหน้า ให้เห็นหน้าคุณและบัตรชัดในรูปเดียว" value={form.selfie} onChange={(v) => set("selfie", v)} error={errors.selfie} capture="user" />
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="type-h2">3. ยืนยันและส่ง</h2>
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
          {problem && (
            <p role="alert" className="tone-warn text-sm">
              {problem}
            </p>
          )}
          <button type="submit" className="btn-solid self-start">
            ส่งเอกสารให้ตรวจ
          </button>
        </section>
      </form>
    );

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "ร้านของฉัน", href: "/seller" }, { label: "ยืนยันตัวตน" }]} />
        <h1 className="type-h1">ยืนยันตัวตนผู้ขาย</h1>
        <p className="max-w-[640px] text-fg-muted">ยืนยันครั้งเดียว แล้วคุณจะได้หน้าร้านของตัวเอง ผู้ซื้อเห็นป้ายยืนยันตัวตน รีวิว และยอดขายของคุณ</p>
      </div>
      <div className="grid-12 items-start gap-y-8">
        <div className="col-span-full flex min-w-0 flex-col lg:col-span-8">{body}</div>
        <aside className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-4">
          <div className="flex flex-col gap-2 rounded-2xl bg-surface p-6 text-sm">
            <h2 className="type-h3">ได้อะไรเมื่อยืนยันแล้ว</h2>
            <ul className="list-disc space-y-1 pl-6">
              <li>หน้าร้านส่วนตัว รวมของทุกชิ้นของคุณ</li>
              <li>ป้าย “ยืนยันตัวตนแล้ว” บนประกาศ</li>
              <li>รีวิวและคะแนน 5 ดาวจากผู้ซื้อ</li>
              <li>สรุปยอดขายและการโอนเงิน</li>
            </ul>
          </div>
          <MockNote>ระยะทดสอบ: รูปบัตรเก็บในเบราว์เซอร์นี้เท่านั้น ระบบจริงต้องเก็บแบบเข้ารหัส และลบเมื่อตรวจเสร็จ</MockNote>
        </aside>
      </div>
    </main>
  );
}
