"use client";

import Link from "next/link";
import { useId, useState } from "react";
import Breadcrumb from "@/components/Breadcrumb";
import { Field, focusFirstInvalid, StepHeading, Steps, TestModeNote, wait, WalletRules } from "@/components/WalletParts";
import { lastAccount, requestWithdraw, useWallet } from "@/lib/wallet";
import {
  BANKS,
  bankName,
  checkBankAccount,
  checkWithdraw,
  COIN,
  digitsOnly,
  formatAccount,
  formatCoins,
  formatMoney,
  maskAccount,
  WITHDRAW,
  withdrawQuote,
  type BankAccount,
  type WithdrawTx,
} from "@/lib/walletRules";

type Step = "form" | "confirm" | "done";
const STEP_NO: Record<Step, number> = { form: 1, confirm: 2, done: 3 };
const EMPTY: BankAccount = { bank: "", accountNumber: "", accountName: "" };

function Quote({ coins }: { coins: number }) {
  const q = withdrawQuote(coins);
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 rounded-2xl bg-surface p-5 text-sm tabular-nums">
      <dt>ยอดถอน</dt>
      <dd className="text-right">
        {formatCoins(q.coins)} {COIN}
      </dd>
      <dt>ค่าธรรมเนียม</dt>
      <dd className="text-right">
        −{formatCoins(q.fee)} {COIN}
      </dd>
      <dt className="border-t border-line-strong pt-2 text-base font-semibold">เงินที่จะได้รับ</dt>
      <dd className="border-t border-line-strong pt-2 text-right text-xl font-semibold">฿{formatMoney(q.baht)}</dd>
    </dl>
  );
}

export default function WithdrawPage() {
  const { mine, balance, ready } = useWallet();
  const [step, setStep] = useState<Step>("form");
  const [moved, setMoved] = useState(false);
  const [amount, setAmount] = useState("");
  // Starts from the last account used; once the person types, their edits win.
  const [edited, setEdited] = useState<BankAccount | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [accountErrors, setAccountErrors] = useState<Partial<Record<keyof BankAccount, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WithdrawTx | null>(null);
  const amountId = useId();

  const account = edited ?? lastAccount(mine) ?? EMPTY;
  const coins = amount ? Number(amount) : 0;
  const maxNow = Math.min(balance.available, WITHDRAW.maxCoins);
  const tooLow = ready && balance.available < WITHDRAW.minCoins;

  const go = (s: Step) => {
    setStep(s);
    setMoved(true);
  };
  const setField = (k: keyof BankAccount, v: string) => {
    setEdited({ ...account, [k]: v });
    setAccountErrors((e) => ({ ...e, [k]: undefined }));
  };

  const review = (e: React.FormEvent) => {
    e.preventDefault();
    const aErr = checkWithdraw(coins, balance.available);
    const bErr = checkBankAccount(account);
    setAmountError(aErr);
    setAccountErrors(bErr);
    if (!aErr && !Object.keys(bErr).length) {
      setSubmitError(null);
      go("confirm");
    } else focusFirstInvalid(e.currentTarget as HTMLElement);
  };

  const confirm = async () => {
    setBusy(true);
    setSubmitError(null);
    await wait(800);
    try {
      const tx = requestWithdraw(coins, {
        bank: account.bank,
        accountNumber: digitsOnly(account.accountNumber),
        accountName: account.accountName.trim().replace(/\s+/g, " "),
      });
      setResult(tx);
      go("done");
    } catch (e) {
      setSubmitError((e as Error).message);
    }
    setBusy(false);
  };

  let body: React.ReactNode;
  if (!ready) {
    body = <div className="min-h-40" />;
  } else if (step === "done" && result) {
    body = (
      <div className="flex flex-col items-start gap-4 rounded-2xl border border-line p-6 sm:p-8" role="status">
        <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-surface">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </svg>
        </span>
        <StepHeading>ส่งคำขอถอนแล้ว · รออนุมัติ</StepHeading>
        <p className="text-4xl font-semibold tabular-nums">฿{formatMoney(result.baht)}</p>
        <p className="text-fg-muted">
          ทีมงานจะตรวจและโอนเข้า{bankName(result.account.bank)} {maskAccount(result.account.accountNumber)} ภายใน {WITHDRAW.payoutDays}{" "}
          หลังอนุมัติ ระหว่างนี้กัน {formatCoins(result.coins)} {COIN}ไว้ ถ้าคำขอถูกปฏิเสธ {COIN}จะคืนเข้ากระเป๋า
        </p>
        <p className="text-sm text-fg-muted">
          เลขที่รายการ <span className="font-semibold text-fg">{result.ref}</span>
        </p>
        <Link href="/wallet" className="btn-solid mt-2">
          ไปที่กระเป๋า
        </Link>
      </div>
    );
  } else if (step === "confirm") {
    body = (
      <div className="flex flex-col gap-6">
        <StepHeading>ตรวจสอบก่อนยืนยัน</StepHeading>
        <Quote coins={coins} />
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl border border-line p-5">
          <dt className="text-fg-muted">ธนาคาร</dt>
          <dd className="font-semibold">{bankName(account.bank)}</dd>
          <dt className="text-fg-muted">เลขที่บัญชี</dt>
          <dd className="font-semibold tabular-nums">{formatAccount(account.accountNumber)}</dd>
          <dt className="text-fg-muted">ชื่อบัญชี</dt>
          <dd className="font-semibold break-words">{account.accountName.trim()}</dd>
        </dl>
        <p className="tone-high rounded-xl bg-surface px-4 py-3 text-sm font-semibold">
          ตรวจเลขบัญชีให้ถูกต้อง ถ้าโอนเข้าบัญชีผิดอาจเรียกเงินคืนไม่ได้
        </p>
        {submitError && (
          <p role="alert" className="tone-warn text-sm font-semibold">
            {submitError}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-solid min-h-14 flex-[1_1_200px]" disabled={busy} onClick={confirm}>
            {busy ? "กำลังส่งคำขอ…" : `ยืนยันถอน ฿${formatMoney(withdrawQuote(coins).baht)}`}
          </button>
          <button type="button" className="btn-outline min-h-14 flex-[1_1_160px]" disabled={busy} onClick={() => go("form")}>
            แก้ไข
          </button>
        </div>
      </div>
    );
  } else if (tooLow) {
    body = (
      <div className="flex flex-col items-start gap-4 rounded-2xl border border-line p-6 sm:p-8">
        <StepHeading focus={moved}>
          ต้องมีอย่างน้อย {formatCoins(WITHDRAW.minCoins)} {COIN} จึงจะถอนได้
        </StepHeading>
        <p className="text-fg-muted">
          ตอนนี้ใช้ได้ {formatCoins(balance.available)} {COIN}
          {balance.pendingIn > 0 && ` และรอตรวจสลิปอีก ${formatCoins(balance.pendingIn)} ${COIN}`}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/wallet/topup" className="btn-solid">
            เติม{COIN}
          </Link>
          <Link href="/wallet" className="btn-outline">
            กลับไปที่กระเป๋า
          </Link>
        </div>
      </div>
    );
  } else {
    body = (
      <form onSubmit={review} noValidate className="flex flex-col gap-8">
        <StepHeading focus={moved}>ถอนเท่าไร เข้าบัญชีไหน</StepHeading>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-4 text-lg font-semibold">จำนวนที่ถอน</legend>
          <div className="flex flex-col gap-2">
            <label htmlFor={amountId} className="text-sm font-medium">
              จำนวน{COIN}
            </label>
            <div className="flex flex-wrap gap-3">
              <input
                id={amountId}
                className="field min-h-14 flex-[1_1_200px] text-xl font-semibold tabular-nums"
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
              <button
                type="button"
                className="btn-outline min-h-14"
                onClick={() => {
                  setAmount(String(maxNow));
                  setAmountError(null);
                }}
              >
                ถอนทั้งหมด
              </button>
            </div>
            <p id={`${amountId}-hint`} className="text-sm text-fg-muted">
              ใช้ได้ {formatCoins(balance.available)} {COIN} · ขั้นต่ำ {formatCoins(WITHDRAW.minCoins)} {COIN}
            </p>
            {amountError && (
              <p id={`${amountId}-error`} className="tone-warn text-sm">
                {amountError}
              </p>
            )}
          </div>
          <Quote coins={coins} />
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-4 text-lg font-semibold">บัญชีรับเงิน</legend>
          <Field label="ธนาคาร" error={accountErrors.bank}>
            {({ id, describedBy }) => (
              <select
                id={id}
                className="field"
                value={account.bank}
                aria-invalid={Boolean(accountErrors.bank)}
                aria-describedby={describedBy}
                onChange={(e) => setField("bank", e.target.value)}
              >
                <option value="">เลือกธนาคาร</option>
                {BANKS.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="เลขที่บัญชี" hint="10–12 หลัก ไม่ต้องใส่ขีด" error={accountErrors.accountNumber}>
            {({ id, describedBy }) => (
              <input
                id={id}
                className="field tabular-nums"
                inputMode="numeric"
                autoComplete="off"
                value={account.accountNumber}
                aria-invalid={Boolean(accountErrors.accountNumber)}
                aria-describedby={describedBy}
                onChange={(e) => setField("accountNumber", e.target.value.slice(0, 16))}
              />
            )}
          </Field>
          <Field
            label="ชื่อ-นามสกุลเจ้าของบัญชี"
            hint="ตรงกับหน้าสมุดบัญชี และเป็นชื่อเดียวกับเจ้าของบัญชี ReValue"
            error={accountErrors.accountName}
          >
            {({ id, describedBy }) => (
              <input
                id={id}
                className="field"
                autoComplete="name"
                value={account.accountName}
                aria-invalid={Boolean(accountErrors.accountName)}
                aria-describedby={describedBy}
                onChange={(e) => setField("accountName", e.target.value.slice(0, 80))}
              />
            )}
          </Field>
        </fieldset>

        <button type="submit" className="btn-solid min-h-14">
          ตรวจสอบข้อมูล
        </button>
      </form>
    );
  }

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={[{ label: `กระเป๋า${COIN}`, href: "/wallet" }, { label: "ถอนเงิน" }]} />
          <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">ถอนเป็นเงินสด</h1>
        </div>
        {!(tooLow && step === "form") && <Steps labels={["จำนวนและบัญชี", "ตรวจสอบ", "ส่งคำขอ"]} current={STEP_NO[step]} />}
      </div>

      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 max-w-[640px] flex-col gap-6">{body}</div>
        <aside className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1 rounded-2xl border border-line p-6">
            <span className="text-sm text-fg-muted">ใช้ถอนได้</span>
            <span className="text-2xl font-semibold tabular-nums">
              {ready ? formatCoins(balance.available) : "–"} {COIN}
            </span>
            {balance.pendingOut > 0 && (
              <span className="text-sm text-fg-muted">
                กำลังถอนอยู่ {formatCoins(balance.pendingOut)} {COIN}
              </span>
            )}
          </div>
          <WalletRules />
          <TestModeNote />
        </aside>
      </div>
    </main>
  );
}
