"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import Breadcrumb from "@/components/Breadcrumb";
import { CoinIcon, Field, focusFirstInvalid, StepHeading, Steps, TestModeNote, WalletRules } from "@/components/WalletParts";
import { toResizedDataUrl } from "@/lib/image";
import { pollTopup, submitSlip, topUpCard, topUpPromptPay, useWallet } from "@/lib/wallet";
import {
  checkTopup,
  COIN,
  coinsForBaht,
  digitsOnly,
  expiryValid,
  formatCoins,
  formatMoney,
  luhnValid,
  METHOD_LABEL,
  SLIP_REVIEW,
  TOPUP,
  type TopupMethod,
  type TopupTx,
} from "@/lib/walletRules";

type Step = "amount" | "pay" | "done";

const METHODS: { key: TopupMethod; desc: string }[] = [
  { key: "promptpay", desc: `สแกนจ่ายด้วยแอปธนาคาร ${COIN}เข้าทันที` },
  { key: "card", desc: `Visa, Mastercard, JCB ${COIN}เข้าทันที` },
  { key: "slip", desc: `โอนเข้าบัญชี ReValue แล้วแนบสลิป ทีมงานตรวจ${SLIP_REVIEW}` },
];

const STEP_NO: Record<Step, number> = { amount: 1, pay: 2, done: 3 };

const PAY_HEADING: Record<TopupMethod, string> = {
  promptpay: "สแกน QR PromptPay",
  card: "ชำระด้วยบัตร",
  slip: "แนบสลิปโอนเงิน",
};

// Real PromptPay through Opn: create the charge, show its QR, and wait until Opn reports it paid.
function PromptPayStep({ baht, onPaid }: { baht: number; onPaid: (tx: TopupTx) => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [txId, setTxId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const paid = useRef(onPaid);
  useEffect(() => {
    paid.current = onPaid;
  });

  useEffect(() => {
    if (started.current) return; // one charge per visit to this step
    started.current = true;
    topUpPromptPay(baht)
      .then(({ tx, qrUrl }) => {
        setTxId(tx.id);
        setQr(qrUrl);
      })
      .catch((e: Error) => setError(e.message));
  }, [baht]);

  useEffect(() => {
    if (!txId) return;
    const t = setInterval(async () => {
      try {
        const tx = await pollTopup(txId);
        if (tx.status === "approved") {
          clearInterval(t);
          paid.current(tx);
        } else if (tx.status === "rejected") {
          clearInterval(t);
          setError("การชำระเงินไม่สำเร็จหรือหมดเวลา ลองใหม่อีกครั้ง");
        }
      } catch {
        // Network blip: try again on the next tick.
      }
    }, 4000);
    return () => clearInterval(t);
  }, [txId]);

  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-line p-6 text-center">
      {error ? (
        <p role="alert" className="tone-warn font-semibold">
          {error}
        </p>
      ) : qr ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt={`QR PromptPay ยอด ${formatMoney(baht)} บาท`} className="w-60 rounded-2xl border border-line bg-white p-2" />
      ) : (
        <div className="h-60 w-60 animate-pulse rounded-2xl bg-surface" role="img" aria-label="กำลังสร้าง QR" />
      )}
      <p className="flex flex-col">
        <span className="text-sm text-fg-muted">ยอดชำระ</span>
        <span className="text-3xl font-semibold tabular-nums">฿{formatMoney(baht)}</span>
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-left text-sm">
        <li>เปิดแอปธนาคาร เลือกสแกนจ่าย</li>
        <li>สแกน QR นี้ ตรวจยอดให้ตรง แล้วยืนยัน</li>
        <li>{COIN}จะเข้ากระเป๋าทันทีที่จ่ายสำเร็จ หน้านี้จะไปต่อเอง</li>
      </ol>
      {!error && (
        <p aria-live="polite" className="text-sm text-fg-muted">
          รอการชำระเงิน…
        </p>
      )}
      <p className="text-xs text-fg-muted">โหมดทดสอบ: ไม่มีการตัดเงินจริง ทีมงานกด “Mark as paid” ใน Opn Dashboard เพื่อจำลองการจ่าย</p>
    </div>
  );
}

function CardStep({ baht, onPaid }: { baht: number; onPaid: (tx: TopupTx) => void }) {
  const { publicKey } = useWallet();
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [exp, setExp] = useState("");
  const [cvc, setCvc] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [declined, setDeclined] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!luhnValid(number)) next.number = "เลขบัตรไม่ถูกต้อง";
    if (!name.trim()) next.name = "ใส่ชื่อบนบัตร";
    if (!expiryValid(exp, new Date())) next.exp = "ใส่เดือน/ปีที่ยังไม่หมดอายุ เช่น 08/29";
    if (!/^\d{3,4}$/.test(cvc)) next.cvc = "ใส่ 3–4 หลักหลังบัตร";
    setErrors(next);
    setDeclined(null);
    if (Object.keys(next).length) {
      focusFirstInvalid(e.currentTarget as HTMLElement);
      return;
    }
    if (!publicKey) {
      setDeclined("ระบบบัตรยังไม่พร้อม ลองรีเฟรชหน้า");
      return;
    }
    setBusy(true);
    try {
      const [mm, yy] = exp.split("/").map((v) => Number(v.trim()));
      const { tx, authorizeUri } = await topUpCard(baht, { number: digitsOnly(number), name: name.trim(), expMonth: mm, expYear: 2000 + yy, cvc }, publicKey);
      if (authorizeUri) {
        window.location.assign(authorizeUri); // bank's 3-D Secure page, then back to ?return=<id>
        return;
      }
      if (tx.status === "approved") onPaid(tx);
      else setDeclined("ยังไม่ได้รับการยืนยันจากธนาคาร ดูสถานะได้ในประวัติรายการ");
    } catch (e) {
      setDeclined((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-2xl border border-line p-6">
      <p className="rounded-xl bg-surface px-4 py-3 text-sm">
        ใช้บัตรทดสอบของ Opn เท่านั้น: <span className="font-semibold tabular-nums">4242 4242 4242 4242</span> ผ่าน ·{" "}
        <span className="font-semibold tabular-nums">4111 1111 1114 0011</span> ถูกปฏิเสธ · วันหมดอายุเป็นอนาคตและ CVC อะไรก็ได้
      </p>
      <Field label="เลขบัตร" error={errors.number}>
        {({ id, describedBy }) => (
          <input
            id={id}
            className="field tabular-nums"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0000 0000 0000 0000"
            value={number}
            aria-invalid={Boolean(errors.number)}
            aria-describedby={describedBy}
            onChange={(e) =>
              setNumber(
                digitsOnly(e.target.value)
                  .slice(0, 19)
                  .replace(/(\d{4})(?=\d)/g, "$1 "),
              )
            }
          />
        )}
      </Field>
      <Field label="ชื่อบนบัตร" error={errors.name}>
        {({ id, describedBy }) => (
          <input
            id={id}
            className="field"
            autoComplete="off"
            value={name}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="วันหมดอายุ (ดด/ปป)" error={errors.exp}>
          {({ id, describedBy }) => (
            <input
              id={id}
              className="field tabular-nums"
              inputMode="numeric"
              autoComplete="off"
              placeholder="ดด/ปป"
              value={exp}
              aria-invalid={Boolean(errors.exp)}
              aria-describedby={describedBy}
              onChange={(e) => {
                const d = digitsOnly(e.target.value).slice(0, 4);
                setExp(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
              }}
            />
          )}
        </Field>
        <Field label="CVC" error={errors.cvc}>
          {({ id, describedBy }) => (
            <input
              id={id}
              className="field tabular-nums"
              inputMode="numeric"
              autoComplete="off"
              placeholder="123"
              value={cvc}
              aria-invalid={Boolean(errors.cvc)}
              aria-describedby={describedBy}
              onChange={(e) => setCvc(digitsOnly(e.target.value).slice(0, 4))}
            />
          )}
        </Field>
      </div>
      {declined && (
        <p role="alert" className="tone-warn rounded-xl bg-surface px-4 py-3 text-sm font-semibold">
          {declined}
        </p>
      )}
      <button type="submit" className="btn-solid" disabled={busy}>
        {busy ? "กำลังชำระเงิน…" : `จ่าย ฿${formatMoney(baht)}`}
      </button>
      <p className="text-xs text-fg-muted">ข้อมูลบัตรส่งตรงไปที่ Opn ผู้ให้บริการชำระเงิน ReValue ไม่เห็นและไม่เก็บเลขบัตร</p>
    </form>
  );
}

function SlipStep({ baht, onSent }: { baht: number; onSent: (tx: TopupTx) => void }) {
  const [slip, setSlip] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("แนบได้เฉพาะรูปภาพ (JPG, PNG)");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("รูปใหญ่เกิน 10 MB");
      return;
    }
    try {
      setSlip(await toResizedDataUrl(file, 1000));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const send = async () => {
    if (!slip) {
      setError("แนบรูปสลิปก่อนส่ง");
      return;
    }
    setBusy(true);
    try {
      onSent(await submitSlip(baht, slip));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line p-6">
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>
          โอน <span className="font-semibold">฿{formatMoney(baht)}</span> เข้าบัญชีของ ReValue
        </li>
        <li>แนบสลิปที่เห็นยอดเงิน วันเวลา และชื่อผู้โอนชัดเจน</li>
        <li>
          ทีมงานตรวจ{SLIP_REVIEW} แล้ว{COIN}จะเข้ากระเป๋า
        </li>
      </ol>
      <p className="rounded-xl bg-surface px-4 py-3 text-sm">
        บัญชีรับเงินจะแสดงที่นี่เมื่อเปิดระบบจริง · โหมดทดสอบไม่ต้องโอนจริง แนบรูปอะไรก็ได้ ทีมงานอนุมัติในหน้าผู้ดูแล
      </p>

      <input
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {slip ? (
        <div className="flex flex-wrap items-end gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={slip} alt="สลิปที่แนบ" className="max-h-80 w-auto max-w-full rounded-xl border border-line" />
          <label htmlFor={inputId} className="btn-outline min-h-10 cursor-pointer px-4 text-sm">
            เปลี่ยนรูป
          </label>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-line-strong p-6 text-center hover:bg-surface"
        >
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 16V4M7 9l5-5 5 5" />
            <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
          </svg>
          <span className="font-semibold">เลือกรูปสลิป</span>
          <span className="text-sm text-fg-muted">JPG หรือ PNG ไม่เกิน 10 MB</span>
        </label>
      )}
      {error && (
        <p role="alert" className="tone-warn text-sm">
          {error}
        </p>
      )}
      <button type="button" className="btn-solid" disabled={busy} onClick={send}>
        {busy ? "กำลังส่ง…" : "ส่งสลิปให้ตรวจ"}
      </button>
    </div>
  );
}

export default function TopupPage() {
  const { balance, ready } = useWallet();
  const [step, setStep] = useState<Step>("amount");
  const [moved, setMoved] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<TopupMethod>("promptpay");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [result, setResult] = useState<TopupTx | null>(null);
  const amountId = useId();

  const baht = amount ? Number(amount) : 0;
  const go = (s: Step) => {
    setStep(s);
    setMoved(true);
  };
  const next = (e: React.FormEvent) => {
    e.preventDefault();
    const error = checkTopup(baht);
    setAmountError(error);
    if (error) focusFirstInvalid(e.currentTarget as HTMLElement);
    else go("pay");
  };
  const finish = (tx: TopupTx) => {
    setResult(tx);
    go("done");
  };

  // Back from the bank's 3-D Secure page (?return=<id>): wait for Opn's answer, then show the result.
  const [returnError, setReturnError] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("return");
    if (!id) return;
    let tries = 0;
    let stop = false;
    const check = async () => {
      try {
        const tx = await pollTopup(id);
        if (stop) return;
        if (tx.status === "approved") {
          setResult(tx);
          setStep("done");
        } else if (tx.status === "rejected") setReturnError("บัตรไม่ผ่านการยืนยัน ลองบัตรอื่น หรือเลือกวิธีชำระอื่น");
        else if (++tries < 10) setTimeout(check, 3000);
        else setReturnError("ยังไม่ได้รับการยืนยันจากธนาคาร ดูสถานะได้ในประวัติรายการ");
      } catch (e) {
        if (!stop) setReturnError((e as Error).message);
      }
    };
    check();
    return () => {
      stop = true;
    };
  }, []);

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={[{ label: `กระเป๋า${COIN}`, href: "/wallet" }, { label: `เติม${COIN}` }]} />
          <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">เติม{COIN}</h1>
        </div>
        <Steps labels={["จำนวนเงิน", "ชำระเงิน", "เสร็จ"]} current={STEP_NO[step]} />
      </div>

      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 max-w-[640px] flex-col gap-6">
          {returnError && (
            <p role="alert" className="tone-warn rounded-2xl bg-surface px-4 py-3 font-semibold">
              {returnError}
            </p>
          )}
          {step === "amount" && (
            <form onSubmit={next} noValidate className="flex flex-col gap-6">
              <StepHeading focus={moved}>จะเติมเท่าไร</StepHeading>
              <div className="flex flex-col gap-2">
                <label htmlFor={amountId} className="text-sm font-medium">
                  จำนวนเงิน (บาท)
                </label>
                <div className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xl font-semibold">
                    ฿
                  </span>
                  <input
                    id={amountId}
                    className="field min-h-14 pl-10 text-xl font-semibold tabular-nums"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0"
                    value={amount}
                    aria-invalid={Boolean(amountError)}
                    aria-describedby={`${amountId}-hint${amountError ? ` ${amountId}-error` : ""}`}
                    onChange={(e) => {
                      setAmount(digitsOnly(e.target.value).replace(/^0+/, "").slice(0, 6));
                      setAmountError(null);
                    }}
                  />
                </div>
                <p id={`${amountId}-hint`} className="text-sm text-fg-muted">
                  ครั้งละ ฿{formatMoney(TOPUP.minBaht)}–฿{formatMoney(TOPUP.maxBaht)}
                </p>
                {amountError && (
                  <p id={`${amountId}-error`} className="tone-warn text-sm">
                    {amountError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label="จำนวนที่ใช้บ่อย">
                  {TOPUP.presets.map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={baht === p}
                      className={`${baht === p ? "btn-solid" : "btn-outline"} min-h-10 px-4 text-sm tabular-nums`}
                      onClick={() => {
                        setAmount(String(p));
                        setAmountError(null);
                      }}
                    >
                      ฿{formatMoney(p)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface p-5">
                <span className="text-sm font-medium">จะได้รับ</span>
                <span className="flex items-center gap-2 text-2xl font-semibold tabular-nums" aria-live="polite">
                  <CoinIcon size={24} className="text-accent" />
                  {formatCoins(coinsForBaht(baht))} {COIN}
                </span>
              </div>

              <fieldset className="flex flex-col gap-3">
                <legend className="mb-3 text-lg font-semibold">วิธีชำระเงิน</legend>
                {METHODS.map((m) => (
                  <label
                    key={m.key}
                    className={`flex min-h-16 cursor-pointer items-start gap-4 rounded-2xl border p-4 ${
                      method === m.key ? "border-fg bg-surface" : "border-line-strong hover:bg-surface"
                    }`}
                  >
                    <input
                      type="radio"
                      name="method"
                      value={m.key}
                      checked={method === m.key}
                      onChange={() => setMethod(m.key)}
                      className="mt-1 h-5 w-5 flex-none accent-[var(--fg)]"
                    />
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold">{METHOD_LABEL[m.key]}</span>
                      <span className="text-sm text-fg-muted">{m.desc}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <button type="submit" className="btn-solid min-h-14">
                ต่อไป{baht ? ` · ชำระ ฿${formatMoney(baht)}` : ""}
              </button>
            </form>
          )}

          {step === "pay" && (
            <>
              <StepHeading>{PAY_HEADING[method]}</StepHeading>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-4">
                <span className="text-sm">
                  เติม <span className="font-semibold tabular-nums">฿{formatMoney(baht)}</span> ได้{" "}
                  <span className="font-semibold tabular-nums">
                    {formatCoins(coinsForBaht(baht))} {COIN}
                  </span>{" "}
                  · {METHOD_LABEL[method]}
                </span>
                <button type="button" className="btn-outline min-h-10 px-4 text-sm" onClick={() => go("amount")}>
                  แก้ไข
                </button>
              </div>
              {method === "promptpay" && <PromptPayStep baht={baht} onPaid={finish} />}
              {method === "card" && <CardStep baht={baht} onPaid={finish} />}
              {method === "slip" && <SlipStep baht={baht} onSent={finish} />}
            </>
          )}

          {step === "done" && result && (
            <div className="flex flex-col items-start gap-4 rounded-2xl border border-line p-6 sm:p-8" role="status">
              <span
                aria-hidden="true"
                className={`flex h-14 w-14 items-center justify-center rounded-full ${result.status === "approved" ? "bg-inverse text-on-inverse" : "bg-surface text-fg"}`}
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  {result.status === "approved" ? (
                    <path d="M5 12.5l4.5 4.5L19 7" />
                  ) : (
                    <>
                      <circle cx="12" cy="12" r="8.5" />
                      <path d="M12 7.5V12l3 2" />
                    </>
                  )}
                </svg>
              </span>
              <StepHeading>{result.status === "approved" ? "เติมสำเร็จ" : "ส่งสลิปแล้ว รอตรวจ"}</StepHeading>
              <p className="text-4xl font-semibold tabular-nums">
                {result.status === "pending" && <span className="text-2xl text-fg-muted">รอเข้า </span>}+{formatCoins(result.coins)} {COIN}
              </p>
              <p className="text-fg-muted">
                {result.status === "approved"
                  ? `ตอนนี้ใช้ได้ ${formatCoins(balance.available)} ${COIN}`
                  : `${COIN}จะเข้ากระเป๋าหลังทีมงานตรวจสลิป ${SLIP_REVIEW} ดูสถานะได้ในประวัติรายการ`}
              </p>
              <p className="text-sm text-fg-muted">
                เลขที่รายการ <span className="font-semibold text-fg">{result.ref}</span>
              </p>
              <div className="flex w-full flex-wrap gap-3 pt-2">
                <Link href="/wallet" className="btn-solid flex-[1_1_160px]">
                  ไปที่กระเป๋า
                </Link>
                <button
                  type="button"
                  className="btn-outline flex-[1_1_160px]"
                  onClick={() => {
                    setAmount("");
                    setResult(null);
                    go("amount");
                  }}
                >
                  เติมอีก
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1 rounded-2xl border border-line p-6">
            <span className="text-sm text-fg-muted">ยอดใช้ได้ตอนนี้</span>
            <span className="text-2xl font-semibold tabular-nums">
              {ready ? formatCoins(balance.available) : "–"} {COIN}
            </span>
            <Link href="/wallet" className="inline-flex min-h-6 items-center text-sm underline underline-offset-2">
              ดูประวัติรายการ
            </Link>
          </div>
          <WalletRules />
          <TestModeNote />
        </aside>
      </div>
    </main>
  );
}
