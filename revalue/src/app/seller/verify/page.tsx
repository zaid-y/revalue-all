"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { submitKyc, useActor, useCommunity, useVerified } from "@/lib/community";
import { useUser } from "@/lib/data";
import { getSupabase } from "@/lib/supabase/client";
import { ageOn, checkKyc, digits, formatLaserId, formatThaiId, laserDigits, maskThaiId, type KycInput } from "@/lib/sellerRules";
import { BANKS, bankName } from "@/lib/walletRules";
import Breadcrumb from "@/components/Breadcrumb";
import { MockNote, PhotoPicker, day } from "@/components/CommunityParts";
import { nameInput, onlyDigits } from "@/lib/inputRules";

type Errors = ReturnType<typeof checkKyc>;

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
  failed: "ยืนยันด้วย ThaiD ไม่สำเร็จ ลองใหม่ หรือส่งเอกสารให้ทีมงานตรวจแทน",
  cancelled: "ยกเลิกการยืนยันด้วย ThaiD แล้ว เลือกวิธีใหม่ได้เลย",
  mismatch: "ข้อมูลจาก ThaiD ใช้กับบัญชีนี้ไม่ได้ ติดต่อทีมงาน หรือส่งเอกสารให้ตรวจแทน",
};

function ThaidChoice({ result }: { result: string | null }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line-strong p-6">
      <div className="flex flex-col gap-1">
        <h2 className="type-h3">
          ยืนยันด้วยแอป ThaiD <span className="tone-fair text-sm font-semibold">แนะนำ · เร็วที่สุด</span>
        </h2>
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
      <p className="text-sm text-fg-muted">ไม่มีแอป ThaiD หรือไม่ใช่สัญชาติไทย? ส่งเอกสารให้ทีมงานตรวจด้านล่างได้</p>
    </div>
  );
}

// The steps, which fields each one checks before moving on, and its heading.
type Step = { key: string; label: string; title: string; fields: (keyof KycInput)[] };
function stepsFor(kind: KycInput["kind"]): Step[] {
  const who = kind === "company" ? "ผู้มีอำนาจลงนาม" : "คุณ";
  return [
    { key: "id", label: "ข้อมูลบัตร", title: `ข้อมูลตามบัตรประชาชนของ${who}`, fields: ["fullName", "idNumber", "birthDate", "laserId"] },
    { key: "card", label: "รูปบัตร", title: "ถ่ายรูปบัตรประชาชน ด้านหน้าและด้านหลัง", fields: ["idPhoto", "idBackPhoto"] },
    { key: "face", label: "ยืนยันใบหน้า", title: "ถ่ายรูปใบหน้า และรูปถือบัตร", fields: ["facePhoto", "selfie"] },
    { key: "contact", label: "ร้านและติดต่อ", title: "ชื่อร้านและช่องทางติดต่อ", fields: ["shopName", "phone", "address"] },
    { key: "bank", label: "บัญชีรับเงิน", title: "บัญชีธนาคารสำหรับรับเงิน", fields: ["bankCode", "accountNumber", "accountName"] },
    ...(kind === "company"
      ? [{ key: "company", label: "เอกสารบริษัท", title: "เอกสารนิติบุคคล", fields: ["companyName", "companyId", "companyCert", "signerIdCopy"] as (keyof KycInput)[] }]
      : []),
    { key: "review", label: "ตรวจและส่ง", title: "ตรวจข้อมูลแล้วส่ง", fields: ["consent"] },
  ];
}

// 1 — 2 — 3 … across the top. Finished steps can be clicked to go back and fix them.
// Phones show only the numbers (the card below names the step), so 7 steps fit at 375px.
function Stepper({ steps, step, reached, go }: { steps: Step[]; step: number; reached: number; go: (i: number) => void }) {
  return (
    <ol aria-label="ขั้นตอนยืนยันตัวตน" className="flex items-center">
      {steps.map((s, i) => {
        const done = i < step;
        const current = i === step;
        const canGo = i <= reached && !current;
        const dot = (
          <>
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-semibold transition-colors md:h-9 md:w-9 ${
                current ? "border-[3px] border-accent text-fg" : done ? "bg-inverse text-on-inverse" : "border border-line-strong text-fg-muted"
              }`}
            >
              {done ? "✓" : i + 1}
            </span>
            <span className={`hidden text-sm whitespace-nowrap xl:inline ${current ? "font-semibold" : "text-fg-muted"}`}>{s.label}</span>
            <span className="sr-only">
              {s.label}
              {done ? " (เสร็จแล้ว)" : current ? " (ขั้นตอนปัจจุบัน)" : ""}
            </span>
          </>
        );
        return (
          <li key={s.key} aria-current={current ? "step" : undefined} className={`flex items-center ${i < steps.length - 1 ? "flex-1" : ""}`}>
            {canGo ? (
              <button type="button" onClick={() => go(i)} className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full hover:underline">
                {dot}
              </button>
            ) : (
              <span className="flex min-h-11 items-center gap-2">{dot}</span>
            )}
            {i < steps.length - 1 && <span aria-hidden="true" className={`mx-1 h-px min-w-2 flex-1 md:mx-2 ${done ? "bg-fg" : "bg-line-strong"}`} />}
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

// A labelled text field with hint and error, wired for screen readers.
function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: (a11y: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const describedBy = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy })}
      {hint && (
        <p id={`${id}-h`} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-e`} className="tone-warn text-sm font-medium">
          {error}
        </p>
      )}
    </div>
  );
}

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

// Day / month / Buddhist year, like the card. Stored as YYYY-MM-DD (Gregorian).
function BirthDate({ id, value, onChange, error }: { id: string; value: string; onChange: (v: string) => void; error?: string }) {
  const [y, m, d] = value ? value.split("-") : ["", "", ""];
  const [parts, setParts] = useState({ d: d ? String(Number(d)) : "", m: m ? String(Number(m)) : "", y: y ? String(Number(y) + 543) : "" });
  const thisYearBE = new Date().getFullYear() + 543;
  const update = (patch: Partial<typeof parts>) => {
    const next = { ...parts, ...patch };
    setParts(next);
    onChange(next.d && next.m && next.y ? `${Number(next.y) - 543}-${next.m.padStart(2, "0")}-${next.d.padStart(2, "0")}` : "");
  };
  const select = "field min-w-0";
  return (
    <fieldset className="flex min-w-0 flex-col gap-2" aria-describedby={error ? `${id}-e` : undefined}>
      <legend className="mb-2 font-semibold">วันเดือนปีเกิด (ตามบัตร)</legend>
      <div className="grid grid-cols-[1fr_2fr_1.4fr] gap-2">
        <select aria-label="วันที่" className={select} value={parts.d} onChange={(e) => update({ d: e.target.value })} aria-invalid={Boolean(error)}>
          <option value="">วัน</option>
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <select aria-label="เดือน" className={select} value={parts.m} onChange={(e) => update({ m: e.target.value })} aria-invalid={Boolean(error)}>
          <option value="">เดือน</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
        <select aria-label="ปี พ.ศ." className={select} value={parts.y} onChange={(e) => update({ y: e.target.value })} aria-invalid={Boolean(error)}>
          <option value="">ปี พ.ศ.</option>
          {Array.from({ length: 90 }, (_, i) => thisYearBE - 7 - i).map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p id={`${id}-e`} className="tone-warn text-sm font-medium">
          {error}
        </p>
      )}
    </fieldset>
  );
}

const EMPTY: KycInput = {
  kind: "person",
  fullName: "",
  idNumber: "",
  birthDate: "",
  laserId: "",
  idPhoto: null,
  idBackPhoto: null,
  facePhoto: null,
  selfie: null,
  shopName: "",
  phone: "",
  address: "",
  bankCode: BANKS[0].code,
  accountNumber: "",
  accountName: "",
  companyName: "",
  companyId: "",
  companyCert: null,
  signerIdCopy: null,
  consent: false,
};

const formatPhone = (s: string) => {
  const d = digits(s).slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join("-");
};

export default function VerifyPage() {
  const { actor, ready } = useActor();
  const { user } = useUser();
  const store = useCommunity();
  const { verified, request } = useVerified(actor?.id);
  const [form, setForm] = useState<KycInput>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0); // furthest step opened, so the stepper can jump back
  const [again, setAgain] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [payoutNote, setPayoutNote] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const id = useId();
  const steps = stepsFor(form.kind);
  const current = steps[Math.min(step, steps.length - 1)];
  const set = <K extends keyof KycInput>(k: K, v: KycInput[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const [thaidResult, setThaidResult] = useState<string | null>(null);
  // Coming back from ThaiD: ?thaid=failed|cancelled|mismatch (success shows up as "verified").
  useEffect(() => {
    if (!THAID_ON) return;
    const r = new URLSearchParams(window.location.search).get("thaid");
    if (r) queueMicrotask(() => setThaidResult(r));
  }, []);

  // After moving between steps, put keyboard and screen-reader focus on the new step's heading.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const go = (i: number) => {
    moved.current = true;
    setProblem(null);
    setStep(i);
    setReached((r) => Math.max(r, i));
  };
  const focusFirstError = () => setTimeout(() => card.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

  // Check only this step's fields; show the problems and stay.
  const next = () => {
    const all = checkKyc(form);
    const e = Object.fromEntries(current.fields.filter((f) => all[f]).map((f) => [f, all[f]])) as Errors;
    setErrors(e);
    if (Object.keys(e).length) return focusFirstError();
    go(step + 1);
  };

  const send = async () => {
    if (!actor || sending) return;
    const all = checkKyc(form);
    setErrors(all);
    const firstBad = steps.findIndex((s) => s.fields.some((f) => all[f]));
    if (firstBad >= 0) {
      if (firstBad !== step) go(firstBad);
      else focusFirstError();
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
        kind: form.kind,
        birthDate: form.birthDate,
        laserId: laserDigits(form.laserId),
        idBackPhoto: form.idBackPhoto ?? undefined,
        facePhoto: form.facePhoto ?? undefined,
        shopName: form.shopName.trim(),
        phone: digits(form.phone),
        address: form.address.trim(),
        ...(form.kind === "company"
          ? { companyName: form.companyName.trim(), companyId: digits(form.companyId), companyCert: form.companyCert ?? undefined, signerIdCopy: form.signerIdCopy ?? undefined }
          : {}),
      });
    } catch (err) {
      setProblem((err as Error).message);
      setSending(false);
      return;
    }
    // The documents are in. Save the payout account through the existing endpoint; a failure here
    // doesn't undo the request, the seller can add the account later in settings.
    if (getSupabase()) {
      const res = await fetch("/api/payout-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankCode: form.bankCode, accountNumber: digits(form.accountNumber), accountName: form.accountName.trim() }),
      }).catch(() => null);
      const data = res ? await res.json().catch(() => ({})) : {};
      if (!res?.ok) setPayoutNote(`ส่งเอกสารแล้ว แต่บันทึกบัญชีรับเงินไม่สำเร็จ${data.error ? ` (${data.error})` : ""} เพิ่มได้ภายหลังในหน้าตั้งค่า`);
    }
    setSending(false);
    setAgain(false);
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
        <p>ส่งเมื่อ {day(request.createdAt)} ทีมงานตรวจภายใน 1 วันทำการ</p>
        {payoutNote && <p className="tone-warn mt-2 font-medium">{payoutNote}</p>}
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
    const last = step === steps.length - 1;
    const age = ageOn(form.birthDate, new Date());
    body = (
      <div className="flex flex-col gap-6">
        {THAID_ON && step === 0 && (
          <>
            <ThaidChoice result={thaidResult} />
            <p className="type-h3">หรือส่งเอกสารให้ทีมงานตรวจ</p>
          </>
        )}
        <Stepper steps={steps} step={step} reached={reached} go={go} />

        <div ref={card} className="flex flex-col gap-6 rounded-2xl border border-line bg-surface p-6 md:p-8">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-fg-muted">
              ขั้นที่ {step + 1} จาก {steps.length} · {current.label}
            </p>
            <h2 ref={heading} tabIndex={-1} className="type-h2 outline-none">
              {current.title}
            </h2>
          </div>

          {current.key === "id" && (
            <div className="flex flex-col gap-6">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 font-semibold">ขายในนาม</legend>
                <div className="grid grid-cols-2 gap-2 sm:max-w-md">
                  {(["person", "company"] as const).map((k) => (
                    <label
                      key={k}
                      className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-line text-sm font-medium has-[:checked]:border-fg has-[:checked]:bg-fg has-[:checked]:text-page has-[:focus-visible]:outline-2"
                    >
                      <input type="radio" name="kind" value={k} checked={form.kind === k} onChange={() => set("kind", k)} className="sr-only" />
                      {k === "person" ? "บุคคลธรรมดา" : "นิติบุคคล (บริษัท/ห้าง)"}
                    </label>
                  ))}
                </div>
                {form.kind === "company" && <p className="text-sm text-fg-muted">กรอกข้อมูลของผู้มีอำนาจลงนาม แล้วแนบเอกสารบริษัทในขั้นถัดไป</p>}
              </fieldset>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field id={`${id}-n`} label="ชื่อ-นามสกุล" hint="สะกดให้ตรงกับบัตร" error={errors.fullName}>
                  {(a) => <input {...a} className="field" autoComplete="name" value={form.fullName} onChange={(e) => set("fullName", nameInput(e.target.value))} placeholder="เช่น สมชาย ใจดี" />}
                </Field>
                <Field id={`${id}-i`} label="เลขบัตรประชาชน 13 หลัก" hint="ทีมงานเห็นแค่ 3 หลักท้าย ผู้ซื้อไม่เห็น" error={errors.idNumber}>
                  {(a) => (
                    <input
                      {...a}
                      className="field tabular-nums"
                      inputMode="numeric"
                      autoComplete="off"
                      value={formatThaiId(form.idNumber)}
                      onChange={(e) => set("idNumber", digits(e.target.value).slice(0, 13))}
                      placeholder="x-xxxx-xxxxx-xx-x"
                    />
                  )}
                </Field>
                <BirthDate id={`${id}-b`} value={form.birthDate} onChange={(v) => set("birthDate", v)} error={errors.birthDate} />
                <Field id={`${id}-l`} label="รหัสหลังบัตร (Laser ID)" hint="ตัวอังกฤษ 2 ตัว + ตัวเลข 10 หลัก ใช้ตรวจกับกรมการปกครองว่าบัตรยังใช้ได้เท่านั้น" error={errors.laserId}>
                  {(a) => (
                    <input
                      {...a}
                      className="field uppercase tabular-nums"
                      autoComplete="off"
                      autoCapitalize="characters"
                      value={formatLaserId(form.laserId)}
                      onChange={(e) => set("laserId", laserDigits(e.target.value))}
                      placeholder="เช่น JT0-1234567-89"
                    />
                  )}
                </Field>
              </div>
            </div>
          )}

          {current.key === "card" && (
            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
              <PhotoPicker label="ด้านหน้าบัตร" value={form.idPhoto} onChange={(v) => set("idPhoto", v)} error={errors.idPhoto} capture="environment" />
              <PhotoPicker label="ด้านหลังบัตร" value={form.idBackPhoto} onChange={(v) => set("idBackPhoto", v)} error={errors.idBackPhoto} capture="environment" />
              <div className="md:col-span-2">
                <Tips items={["ใช้บัตรตัวจริง ไม่ใช่สำเนาหรือรูปจากจอ", "เห็นบัตรทั้งใบ ตัวหนังสืออ่านออก ไม่มีแสงสะท้อน", "ด้านหลังต้องเห็นรหัสเลเซอร์ชัด", "บัตรยังไม่หมดอายุ"]} />
              </div>
            </div>
          )}

          {current.key === "face" && (
            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
              <PhotoPicker label="รูปหน้าตรง" hint="ใช้เทียบกับรูปบนบัตร" value={form.facePhoto} onChange={(v) => set("facePhoto", v)} error={errors.facePhoto} capture="user" />
              <PhotoPicker label="รูปถือบัตรไว้ข้างหน้า" hint="กันการใช้บัตรของคนอื่นมาเปิดร้าน" value={form.selfie} onChange={(v) => set("selfie", v)} error={errors.selfie} capture="user" />
              <div className="md:col-span-2">
                <Tips items={["หน้าตรง เห็นทั้งใบหน้า ในที่สว่าง", "ไม่ใส่หมวก แว่นดำ หรือหน้ากาก", "รูปถือบัตร: ถือบัตรไว้ใกล้หน้า ให้เห็นหน้าคุณและบัตรชัดในรูปเดียว"]} />
              </div>
            </div>
          )}

          {current.key === "contact" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field id={`${id}-s`} label="ชื่อร้าน" hint="ผู้ซื้อเห็นชื่อนี้ที่หน้าร้าน" error={errors.shopName}>
                {(a) => <input {...a} className="field" maxLength={40} value={form.shopName} onChange={(e) => set("shopName", e.target.value)} />}
              </Field>
              <Field id={`${id}-p`} label="เบอร์มือถือ" hint="ทีมงานใช้ติดต่อเมื่อมีเคส ผู้ซื้อไม่เห็น" error={errors.phone}>
                {(a) => <input {...a} className="field tabular-nums" type="tel" inputMode="numeric" autoComplete="tel-national" value={formatPhone(form.phone)} onChange={(e) => set("phone", digits(e.target.value).slice(0, 10))} placeholder="08x-xxx-xxxx" />}
              </Field>
              <div className="md:col-span-2">
                <Field id={`${id}-a`} label="ที่อยู่ปัจจุบัน" error={errors.address}>
                  {(a) => <textarea {...a} rows={2} className="field py-2" autoComplete="street-address" maxLength={300} value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="บ้านเลขที่ ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์" />}
                </Field>
              </div>
              <div className="flex flex-col gap-1 md:col-span-2">
                <span className="font-semibold">อีเมล</span>
                <span className="text-fg-muted">{user?.email ?? (actor.demo ? "(โหมดตัวอย่าง)" : "-")} · อีเมลที่ใช้เข้าสู่ระบบ ยืนยันแล้วตอนสมัคร</span>
              </div>
            </div>
          )}

          {current.key === "bank" && (
            <div className="flex flex-col gap-4">
              <p className="rounded-xl bg-page p-4 text-sm">
                {form.kind === "person" ? (
                  <>
                    ชื่อบัญชีต้องตรงกับชื่อบนบัตร <b>{form.fullName.trim() || "ของคุณ"}</b> เท่านั้น เพื่อกันบัญชีม้าและการฟอกเงิน
                  </>
                ) : (
                  <>บัญชีต้องเป็นชื่อนิติบุคคลตามหนังสือรับรอง ทีมงานตรวจก่อนอนุมัติ</>
                )}
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field id={`${id}-bk`} label="ธนาคาร" error={errors.bankCode}>
                  {(a) => (
                    <select {...a} className="field" value={form.bankCode} onChange={(e) => set("bankCode", e.target.value)}>
                      {BANKS.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field id={`${id}-an`} label="เลขที่บัญชี" hint="เก็บแค่ 4 หลักท้าย เลขเต็มส่งให้ผู้ให้บริการโอนเงินเท่านั้น" error={errors.accountNumber}>
                  {(a) => <input {...a} className="field tabular-nums" inputMode="numeric" autoComplete="off" value={form.accountNumber} onChange={(e) => set("accountNumber", onlyDigits(e.target.value, 15))} />}
                </Field>
                <div className="md:col-span-2">
                  <Field id={`${id}-am`} label="ชื่อบัญชี (ตามสมุดบัญชี)" error={errors.accountName}>
                    {(a) => <input {...a} className="field" value={form.accountName} onChange={(e) => set("accountName", form.kind === "person" ? nameInput(e.target.value) : e.target.value)} placeholder={form.kind === "person" ? form.fullName || "ชื่อ-นามสกุล" : "บริษัท … จำกัด"} />}
                  </Field>
                </div>
              </div>
            </div>
          )}

          {current.key === "company" && (
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
              <Field id={`${id}-cn`} label="ชื่อนิติบุคคล" error={errors.companyName}>
                {(a) => <input {...a} className="field" maxLength={120} value={form.companyName} onChange={(e) => set("companyName", e.target.value)} placeholder="บริษัท … จำกัด" />}
              </Field>
              <Field id={`${id}-ci`} label="เลขทะเบียนนิติบุคคล 13 หลัก" error={errors.companyId}>
                {(a) => <input {...a} className="field tabular-nums" inputMode="numeric" autoComplete="off" value={form.companyId} onChange={(e) => set("companyId", onlyDigits(e.target.value, 13))} />}
              </Field>
              <PhotoPicker label="หนังสือรับรองบริษัท (DBD)" hint="ถ่ายให้เห็นทั้งหน้า อายุไม่เกิน 6 เดือน" value={form.companyCert} onChange={(v) => set("companyCert", v)} error={errors.companyCert} capture="environment" />
              <PhotoPicker label="สำเนาบัตรผู้มีอำนาจลงนาม" hint="เซ็นรับรองสำเนาถูกต้องด้วยปากกาสีน้ำเงิน" value={form.signerIdCopy} onChange={(v) => set("signerIdCopy", v)} error={errors.signerIdCopy} capture="environment" />
            </div>
          )}

          {current.key === "review" && (
            <div className="flex flex-col gap-6">
              <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                {[
                  ["ขายในนาม", form.kind === "person" ? "บุคคลธรรมดา" : `นิติบุคคล · ${form.companyName}`, 0],
                  ["ชื่อ-นามสกุล", form.fullName.trim(), 0],
                  ["เลขบัตรประชาชน", maskThaiId(form.idNumber), 0],
                  ["วันเกิด", form.birthDate ? `${day(form.birthDate)}${age !== null ? ` · อายุ ${age} ปี` : ""}` : "-", 0],
                  ["รหัสหลังบัตร", formatLaserId(form.laserId), 0],
                  ["ชื่อร้าน", form.shopName.trim(), 3],
                  ["เบอร์มือถือ", formatPhone(form.phone), 3],
                  ["ที่อยู่", form.address.trim(), 3],
                  ["บัญชีรับเงิน", `${bankName(form.bankCode)} · ${form.accountName.trim()} · ลงท้าย ${digits(form.accountNumber).slice(-4)}`, 4],
                ].map(([label, value, to]) => (
                  <div key={label as string} className="flex min-w-0 flex-col gap-1">
                    <dt className="text-fg-muted">{label}</dt>
                    <dd className="flex flex-wrap items-baseline gap-x-2 font-semibold break-words">
                      {value}
                      <button type="button" onClick={() => go(to as number)} className="inline-flex min-h-11 items-center text-sm font-normal underline underline-offset-2">
                        แก้ไข
                      </button>
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap gap-4">
                {[
                  { src: form.idPhoto, label: "หน้าบัตร", to: 1 },
                  { src: form.idBackPhoto, label: "หลังบัตร", to: 1 },
                  { src: form.facePhoto, label: "หน้าตรง", to: 2 },
                  { src: form.selfie, label: "ถือบัตร", to: 2 },
                  ...(form.kind === "company"
                    ? [
                        { src: form.companyCert, label: "หนังสือรับรอง", to: 5 },
                        { src: form.signerIdCopy, label: "สำเนาบัตร", to: 5 },
                      ]
                    : []),
                ].map((p) => (
                  <figure key={p.label} className="flex flex-col gap-1">
                    {p.src && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.src} alt={p.label} className="h-24 w-24 rounded-xl border border-line object-cover" />
                    )}
                    <figcaption className="text-sm">
                      {p.label}{" "}
                      <button type="button" onClick={() => go(p.to)} className="inline-flex min-h-11 items-center underline underline-offset-2">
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
                    ยืนยันว่าข้อมูลเป็นความจริง และยินยอมให้ ReValue ใช้ข้อมูลและรูปเหล่านี้เพื่อยืนยันตัวตนผู้ขาย และตรวจบัตรกับกรมการปกครองเท่านั้น ตาม{" "}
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
        <p className="max-w-[640px] text-fg-muted">ใช้เวลาประมาณ 5 นาที เตรียมบัตรประชาชนตัวจริงและสมุดบัญชีธนาคารไว้ ยืนยันครั้งเดียวแล้วลงขายและเปิดหน้าร้านได้</p>
      </div>
      <div className="grid-12 items-start gap-y-6">
        <div className="col-span-full flex min-w-0 flex-col lg:col-span-8">{body}</div>
        <aside className="col-span-full flex min-w-0 flex-col gap-4 lg:col-span-4">
          <div className="flex flex-col gap-2 rounded-2xl bg-surface p-6 text-sm">
            <h2 className="type-h3">เตรียมให้พร้อม</h2>
            <ul className="list-disc space-y-1 pl-6">
              <li>บัตรประชาชนตัวจริง</li>
              <li>มือถือที่มีกล้อง</li>
              <li>บัญชีธนาคารชื่อเดียวกับบัตร</li>
              <li>นิติบุคคล: หนังสือรับรองบริษัท และสำเนาบัตรผู้มีอำนาจลงนาม</li>
            </ul>
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-line p-6 text-sm">
            <h2 className="type-h3">ข้อมูลของคุณ</h2>
            <p className="text-fg-muted">ใช้ยืนยันตัวตนเท่านั้น เฉพาะเจ้าหน้าที่ที่ตรวจเห็นรูปและรหัสหลังบัตร ผู้ซื้อเห็นแค่ชื่อร้านและป้ายยืนยันตัวตน</p>
          </div>
          <MockNote>ระยะทดสอบ: รูปบัตรเก็บในเบราว์เซอร์นี้เท่านั้น ระบบจริงต้องเก็บแบบเข้ารหัส และลบเมื่อตรวจเสร็จ</MockNote>
        </aside>
      </div>
    </main>
  );
}
