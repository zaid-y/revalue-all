"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useUser } from "@/lib/data";
import { BANK_SWIFT, checkPayoutInfo, digits, namesMatch, type PayoutInfo } from "@/lib/sellerRules";
import { useVerified } from "@/lib/community";
import { getSupabase } from "@/lib/supabase/client";
import { BANKS, bankName } from "@/lib/walletRules";
import { nameInput, onlyDigits, swiftInput } from "@/lib/inputRules";

type Saved = { bank_code: string; last_digits: string; account_name: string } | null;

const EMPTY: PayoutInfo = {
  email: "",
  firstName: "",
  lastName: "",
  bankCode: BANKS[0].code,
  accountNumber: "",
  nationality: "ไทย",
  swift: BANK_SWIFT[BANKS[0].code] ?? "",
  street: "",
  city: "",
  province: "",
  postCode: "",
};

// Payout details for sellers: who gets the money and where. The bank account goes to the
// payment provider (only the last digits are kept); see SELLER-SHOP.md for the other fields.
export default function PayoutInfoForm() {
  const { user } = useUser();
  const [form, setForm] = useState<PayoutInfo>(EMPTY);
  const [errors, setErrors] = useState<ReturnType<typeof checkPayoutInfo>>({});
  const [saved, setSaved] = useState<Saved>(null);
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "fair" | "warn"; text: string } | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const id = useId();
  const demo = !getSupabase();
  // The name from the identity check: the account must be in that person's name.
  const { request: kyc } = useVerified(user?.id);
  const kycName = kyc && kyc.status !== "rejected" ? kyc.fullName : "";

  // Start the owner fields from the verified name, so most sellers don't type it twice.
  useEffect(() => {
    if (!kycName) return;
    const [first, ...rest] = kycName.trim().split(/\s+/);
    queueMicrotask(() => setForm((f) => (f.firstName || f.lastName ? f : { ...f, firstName: first ?? "", lastName: rest.join(" ") })));
  }, [kycName]);

  // The current account, and the signed-in email as a starting value.
  useEffect(() => {
    if (user?.email) queueMicrotask(() => setForm((f) => (f.email ? f : { ...f, email: user.email! })));
    if (demo) return;
    fetch("/api/payout-account")
      .then((r) => (r.ok ? r.json() : { account: null }))
      .then((d) => {
        setSaved(d.account);
        setEditing(!d.account);
      })
      .catch(() => {});
  }, [user, demo]);

  const set = <K extends keyof PayoutInfo>(k: K, v: PayoutInfo[K]) => setForm((f) => ({ ...f, [k]: v }));

  const field = (k: keyof PayoutInfo, label: string, input: React.ReactNode, hint?: string) => (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-${k}`} className={`text-sm font-medium ${errors[k] ? "tone-warn" : ""}`}>
        {label}
      </label>
      {input}
      {hint && !errors[k] && (
        <p id={`${id}-${k}-h`} className="text-xs text-fg-muted">
          {hint}
        </p>
      )}
      {errors[k] && (
        <p id={`${id}-${k}-e`} className="tone-warn text-sm font-medium">
          {errors[k]}
        </p>
      )}
    </div>
  );
  const a11y = (k: keyof PayoutInfo, hint?: boolean) => ({
    id: `${id}-${k}`,
    "aria-invalid": Boolean(errors[k]),
    "aria-describedby": errors[k] ? `${id}-${k}-e` : hint ? `${id}-${k}-h` : undefined,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const next = checkPayoutInfo(form);
    if (!next.firstName && !next.lastName && kycName && namesMatch(kycName, `${form.firstName} ${form.lastName}`) === false)
      next.firstName = `ชื่อบัญชีต้องตรงกับชื่อที่ยืนยันตัวตนไว้ (${kycName}) ใช้บัญชีของคนอื่นรับเงินไม่ได้`;
    setErrors(next);
    if (Object.keys(next).length) {
      setTimeout(() => ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const accountName = `${form.firstName.trim()} ${form.lastName.trim()}`;
    if (demo) {
      // No database: show what would be saved, keep nothing.
      setSaved({ bank_code: form.bankCode, last_digits: digits(form.accountNumber).slice(-4), account_name: accountName });
      setEditing(false);
      setForm((f) => ({ ...f, accountNumber: "" }));
      setStatus({ tone: "fair", text: "โหมดตัวอย่าง: ตรวจข้อมูลผ่าน แต่ยังไม่ได้บันทึก" });
      return;
    }
    setBusy(true);
    const res = await fetch("/api/payout-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bankCode: form.bankCode,
        accountNumber: digits(form.accountNumber),
        accountName,
        // Not stored by the API yet (SELLER-SHOP.md lists the columns); sent so nothing changes here when it is.
        email: form.email.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        nationality: form.nationality,
        swift: form.swift.trim().toUpperCase(),
        address: { street: form.street.trim(), city: form.city.trim(), province: form.province.trim(), postCode: form.postCode.trim() },
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setStatus({ tone: "warn", text: data.error ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" });
      return;
    }
    setSaved(data.account);
    setEditing(false);
    setForm((f) => ({ ...f, accountNumber: "" }));
    setStatus({ tone: "fair", text: data.startedPayouts ? `บันทึกแล้ว · เริ่มโอนเงินที่รออยู่ ${data.startedPayouts} รายการ` : "บันทึกแล้ว" });
  };

  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-6 rounded-2xl bg-surface p-6">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-t`} className="type-h3 tone-high">
          ข้อมูลทั่วไป
        </h2>
        <p className="text-sm text-fg-muted">
          ข้อมูลผู้รับเงิน ต้องตรงกับสมุดบัญชีธนาคาร{kycName && <> และเป็นบัญชีชื่อ <b className="text-fg">{kycName}</b> ตามที่ยืนยันตัวตนไว้</>}
        </p>
      </div>

      {status && (
        <p role="status" className={`tone-${status.tone} rounded-xl bg-page p-4 text-sm font-medium`}>
          {status.text}
        </p>
      )}

      {saved && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-page p-4">
          <div className="flex flex-col">
            <span className="font-semibold">{bankName(saved.bank_code)}</span>
            <span className="text-sm text-fg-muted">
              {saved.account_name} · เลขบัญชีลงท้าย {saved.last_digits}
            </span>
          </div>
          <button type="button" className="btn-outline min-h-11 px-4 text-sm" onClick={() => setEditing(true)}>
            แก้ไขข้อมูล
          </button>
        </div>
      ) : (
        <form ref={ref} noValidate onSubmit={submit} className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            {field("email", "อีเมล", <input type="email" autoComplete="email" className="field" value={form.email} onChange={(e) => set("email", e.target.value)} {...a11y("email")} />)}
            {field("firstName", "ชื่อเจ้าของบัญชี", <input autoComplete="given-name" className="field" value={form.firstName} onChange={(e) => set("firstName", nameInput(e.target.value, 60))} {...a11y("firstName")} />)}
            {field("lastName", "นามสกุลเจ้าของบัญชี", <input autoComplete="family-name" className="field" value={form.lastName} onChange={(e) => set("lastName", nameInput(e.target.value, 60))} {...a11y("lastName")} />)}
            {field(
              "bankCode",
              "ธนาคาร",
              <select
                className="field"
                value={form.bankCode}
                onChange={(e) => setForm((f) => ({ ...f, bankCode: e.target.value, swift: BANK_SWIFT[e.target.value] ?? "" }))}
                {...a11y("bankCode")}
              >
                {BANKS.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </select>,
            )}
            {field(
              "accountNumber",
              "เลขที่บัญชี",
              <input inputMode="numeric" autoComplete="off" className="field tabular-nums" value={form.accountNumber} onChange={(e) => set("accountNumber", onlyDigits(e.target.value, 15))} {...a11y("accountNumber", true)} />,
              "เก็บแค่ 4 หลักท้าย เลขเต็มส่งให้ผู้ให้บริการโอนเงินเท่านั้น",
            )}
            {field(
              "nationality",
              "สัญชาติ",
              <select className="field" value={form.nationality} onChange={(e) => set("nationality", e.target.value)} {...a11y("nationality")}>
                <option>ไทย</option>
                <option>อื่นๆ</option>
              </select>,
            )}
            {field(
              "swift",
              "รหัส SWIFT ของธนาคาร",
              <input autoComplete="off" className="field uppercase" value={form.swift} onChange={(e) => set("swift", swiftInput(e.target.value))} {...a11y("swift", true)} />,
              "เติมให้อัตโนมัติสำหรับธนาคารหลัก ตรวจได้จากแอปธนาคาร",
            )}
            {field("street", "ที่อยู่ (บ้านเลขที่ ถนน ตำบล)", <input autoComplete="street-address" className="field" value={form.street} onChange={(e) => set("street", e.target.value)} {...a11y("street")} />)}
            {field("city", "อำเภอ / เขต", <input autoComplete="address-level2" className="field" value={form.city} onChange={(e) => set("city", e.target.value)} {...a11y("city")} />)}
            {field("province", "จังหวัด", <input autoComplete="address-level1" className="field" value={form.province} onChange={(e) => set("province", e.target.value)} {...a11y("province")} />)}
            {field("postCode", "รหัสไปรษณีย์", <input inputMode="numeric" autoComplete="postal-code" maxLength={5} className="field tabular-nums" value={form.postCode} onChange={(e) => set("postCode", onlyDigits(e.target.value, 5))} {...a11y("postCode")} />)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-solid" disabled={busy}>
              {busy ? "กำลังบันทึก…" : "บันทึกข้อมูลรับเงิน"}
            </button>
            {saved && (
              <button type="button" className="btn-outline" onClick={() => setEditing(false)}>
                ยกเลิก
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
