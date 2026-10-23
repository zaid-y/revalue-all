"use client";

import { useId, useState } from "react";
import AdminNav from "@/components/AdminNav";
import Breadcrumb from "@/components/Breadcrumb";
import { StatusLabel, when } from "@/components/WalletParts";
import { decide, useAdminWallet } from "@/lib/wallet";
import {
  bankName,
  COIN,
  digitsOnly,
  formatAccount,
  formatCoins,
  formatMoney,
  METHOD_LABEL,
  type TxStatus,
  type RequestTx,
} from "@/lib/walletRules";

const REASONS: Record<RequestTx["kind"], string[]> = {
  topup: ["ยอดในสลิปไม่ตรงกับยอดที่แจ้ง", "สลิปไม่ชัด อ่านไม่ได้", "สลิปนี้เคยใช้แล้ว", "ไม่พบยอดเงินเข้าบัญชี"],
  withdraw: ["ชื่อบัญชีไม่ตรงกับเจ้าของบัญชี ReValue", "เลขที่บัญชีไม่ถูกต้อง", "พบความผิดปกติ ต้องตรวจสอบเพิ่ม"],
};
const OTHER = "อื่นๆ";

const STATUS_FILTERS: { key: TxStatus | "all"; label: string }[] = [
  { key: "pending", label: "รอดำเนินการ" },
  { key: "approved", label: "อนุมัติแล้ว" },
  { key: "rejected", label: "ปฏิเสธ" },
  { key: "all", label: "ทั้งหมด" },
];
const KIND_FILTERS: { key: RequestTx["kind"] | "all"; label: string }[] = [
  { key: "all", label: "ทุกประเภท" },
  { key: "topup", label: `เติม${COIN}` },
  { key: "withdraw", label: "ถอนเงิน" },
];

function RequestCard({ tx, onDecided }: { tx: RequestTx; onDecided: (id: string) => void }) {
  const [mode, setMode] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [bigSlip, setBigSlip] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const otherId = useId();

  const finalReason = reason === OTHER ? other.trim() : reason;
  const owner = tx.ownerName ?? "คุณ (บัญชีนี้)";

  const submit = async (status: "approved" | "rejected") => {
    setBusy(true);
    setError(null);
    try {
      await decide(tx.id, status, status === "rejected" ? finalReason : undefined);
      onDecided(tx.id);
      setMode(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const copyAccount = async () => {
    if (tx.kind !== "withdraw") return;
    try {
      await navigator.clipboard.writeText(digitsOnly(tx.account.accountNumber));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("คัดลอกไม่ได้ ลองเลือกข้อความเอง");
    }
  };

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-line p-6" aria-label={`${tx.ref} ${owner}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col">
          <span className="text-lg font-semibold">
            {tx.kind === "topup" ? `เติม${COIN} · ${METHOD_LABEL[tx.method]}` : "ถอนเงินเข้าบัญชี"}
          </span>
          <span className="text-sm text-fg-muted">
            {tx.ref} · {when(tx.createdAt)}
          </span>
          <span className="text-sm">ผู้ใช้: {owner}</span>
        </div>
        <StatusLabel tx={tx} />
      </div>

      {tx.kind === "topup" ? (
        <div className="flex flex-wrap items-start gap-6">
          {tx.slip && (
            <button
              type="button"
              aria-expanded={bigSlip}
              aria-label={bigSlip ? "ย่อรูปสลิป" : "ขยายรูปสลิป"}
              className="flex-none cursor-zoom-in overflow-hidden rounded-xl border border-line"
              onClick={() => setBigSlip((b) => !b)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={tx.slip} alt={`สลิปของ ${owner}`} className={bigSlip ? "max-h-[640px] w-auto max-w-full" : "h-40 w-auto"} />
            </button>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-fg-muted">ยอดที่แจ้ง</dt>
            <dd className="text-xl font-semibold tabular-nums">฿{formatMoney(tx.baht)}</dd>
            <dt className="text-fg-muted">จะเติมให้</dt>
            <dd className="font-semibold tabular-nums">
              {formatCoins(tx.coins)} {COIN}
            </dd>
            {tx.cardLast4 && (
              <>
                <dt className="text-fg-muted">บัตร</dt>
                <dd>•••• {tx.cardLast4}</dd>
              </>
            )}
          </dl>
          {tx.status === "pending" && tx.method === "slip" && (
            <ul className="w-full list-disc space-y-1 rounded-xl bg-surface py-4 pr-4 pl-9 text-sm">
              <li>ยอดในสลิปตรงกับ ฿{formatMoney(tx.baht)}</li>
              <li>วันเวลาโอนล่าสุด ไม่ใช่สลิปเก่า</li>
              <li>บัญชีปลายทางเป็นของ ReValue</li>
              <li>เลขอ้างอิงในสลิปไม่ซ้ำกับรายการที่เคยอนุมัติ และพบยอดเข้าในแอปธนาคารจริง</li>
            </ul>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 rounded-xl bg-surface p-4 text-sm">
            <dt className="text-fg-muted">ธนาคาร</dt>
            <dd className="font-semibold">{bankName(tx.account.bank)}</dd>
            <dt className="text-fg-muted">เลขที่บัญชี</dt>
            <dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold tabular-nums">{formatAccount(tx.account.accountNumber)}</span>
              <button type="button" className="inline-flex min-h-6 items-center underline underline-offset-2" onClick={copyAccount}>
                {copied ? "คัดลอกแล้ว" : "คัดลอก"}
              </button>
            </dd>
            <dt className="text-fg-muted">ชื่อบัญชี</dt>
            <dd className="font-semibold break-words">{tx.account.accountName}</dd>
          </dl>
          <dl className="grid grid-cols-[1fr_auto] content-start gap-x-4 gap-y-1 rounded-xl border border-line p-4 text-sm tabular-nums">
            <dt>ถอน</dt>
            <dd className="text-right">
              {formatCoins(tx.coins)} {COIN}
            </dd>
            <dt>ค่าธรรมเนียม</dt>
            <dd className="text-right">
              −{formatCoins(tx.fee)} {COIN}
            </dd>
            <dt className="font-semibold">ต้องโอน</dt>
            <dd className="text-right text-xl font-semibold">฿{formatMoney(tx.baht)}</dd>
          </dl>
        </div>
      )}

      {error && <p className="tone-warn rounded-lg bg-surface px-4 py-3 text-sm">{error}</p>}

      {tx.status !== "pending" ? (
        <p className={`${tx.status === "approved" ? "tone-fair" : "tone-warn"} font-semibold`} role="status">
          {tx.status === "approved" ? "อนุมัติแล้ว" : `ปฏิเสธแล้ว · ${tx.reason ?? "ไม่ระบุเหตุผล"}`}
          {tx.decidedAt && <span className="font-normal text-fg-muted"> · {when(tx.decidedAt)}</span>}
        </p>
      ) : mode === "approve" ? (
        <div className="flex flex-col gap-3 rounded-xl bg-surface p-5">
          <p className="font-semibold">
            {tx.kind === "topup"
              ? `ยืนยันว่ายอด ฿${formatMoney(tx.baht)} เข้าบัญชี ReValue แล้ว และเติม ${formatCoins(tx.coins)} ${COIN} ให้ผู้ใช้?`
              : `ยืนยันว่าโอน ฿${formatMoney(tx.baht)} เข้า${bankName(tx.account.bank)} ${formatAccount(tx.account.accountNumber)} แล้ว?`}
          </p>
          <p className="text-sm text-fg-muted">ตัดสินแล้วเปลี่ยนไม่ได้ · หน้านี้เป็นข้อมูลจำลอง ไม่มีการโอนเงินจริง</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-solid" disabled={busy} onClick={() => submit("approved")}>
              {busy ? "กำลังบันทึก…" : "ยืนยันอนุมัติ"}
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => setMode(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : mode === "reject" ? (
        <div className="flex flex-col gap-4 rounded-xl bg-surface p-5">
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-2 font-semibold">เหตุผลที่ปฏิเสธ (ผู้ใช้จะเห็นข้อความนี้)</legend>
            {[...REASONS[tx.kind], OTHER].map((r) => (
              <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name={`reason-${tx.id}`}
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="h-5 w-5 flex-none accent-[var(--fg)]"
                />
                {r}
              </label>
            ))}
            {reason === OTHER && (
              <div className="flex flex-col gap-1 pt-2">
                <label htmlFor={otherId} className="text-sm font-medium">
                  ระบุเหตุผล
                </label>
                <input id={otherId} className="field" value={other} maxLength={160} onChange={(e) => setOther(e.target.value)} />
              </div>
            )}
          </fieldset>
          {tx.kind === "withdraw" && (
            <p className="text-sm text-fg-muted">
              {formatCoins(tx.coins)} {COIN}ที่กันไว้จะคืนเข้ากระเป๋าผู้ใช้
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-solid" disabled={busy || !finalReason} onClick={() => submit("rejected")}>
              {busy ? "กำลังบันทึก…" : "ยืนยันปฏิเสธ"}
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => setMode(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-solid min-h-14 flex-[1_1_180px]" onClick={() => setMode("approve")}>
            {tx.kind === "topup" ? `อนุมัติ · เติม${COIN}` : "อนุมัติ · โอนแล้ว"}
          </button>
          <button type="button" className="btn-outline min-h-14 flex-[1_1_180px]" onClick={() => setMode("reject")}>
            ปฏิเสธ
          </button>
        </div>
      )}
    </section>
  );
}

export default function AdminWalletPage() {
  const { all, ready, error } = useAdminWallet();
  const [status, setStatus] = useState<TxStatus | "all">("pending");
  const [kind, setKind] = useState<RequestTx["kind"] | "all">("all");
  // Requests decided on this visit stay on screen with their result instead of vanishing.
  const [recent, setRecent] = useState<Set<string>>(new Set());

  const pending = all.filter((t) => t.status === "pending");
  const slipCount = pending.filter((t) => t.kind === "topup").length;
  const wdPending = pending.filter((t) => t.kind === "withdraw");
  const toTransfer = wdPending.reduce((sum, t) => sum + t.baht, 0);
  const statusCount = (s: TxStatus | "all") => (s === "all" ? all.length : all.filter((t) => t.status === s).length);

  const shown = all
    .filter((t) => (status === "all" || t.status === status || recent.has(t.id)) && (kind === "all" || t.kind === kind))
    // The queue is first come, first served; finished requests show newest first.
    .sort((a, b) => (status === "pending" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));

  const pick = (fn: () => void) => {
    fn();
    setRecent(new Set());
  };

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: "ผู้ดูแล" }, { label: `เติม-ถอน${COIN}` }]} />
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">คำขอเติม-ถอน{COIN}</h1>
        <AdminNav current="/admin/wallet" />
      </div>

      <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <ul className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "สลิปรอตรวจ", value: ready ? String(slipCount) : "–" },
              { label: "คำขอถอนรออนุมัติ", value: ready ? String(wdPending.length) : "–" },
              { label: "ยอดที่ต้องโอนรวม", value: ready ? `฿${formatMoney(toTransfer)}` : "–" },
            ].map((s) => (
              <li key={s.label} className="flex flex-col gap-1 rounded-2xl bg-surface p-5">
                <span className="text-sm text-fg-muted">{s.label}</span>
                <span className="text-2xl font-semibold tabular-nums">{s.value}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามสถานะ">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={status === f.key}
                className={`${status === f.key ? "btn-solid" : "btn-outline"} min-h-10 px-4 text-sm`}
                onClick={() => pick(() => setStatus(f.key))}
              >
                {f.label} ({ready ? statusCount(f.key) : 0})
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามประเภท">
            {KIND_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={kind === f.key}
                className={`${kind === f.key ? "btn-solid" : "btn-outline"} min-h-10 px-4 text-sm`}
                onClick={() => pick(() => setKind(f.key))}
              >
                {f.label}
              </button>
            ))}
          </div>

          {!ready ? (
            <div className="min-h-40" />
          ) : error ? (
            <div className="rounded-2xl border border-line p-10 text-center text-lg font-semibold">{error}</div>
          ) : shown.length ? (
            shown.map((tx) => <RequestCard key={tx.id} tx={tx} onDecided={(id) => setRecent((r) => new Set(r).add(id))} />)
          ) : (
            <div className="rounded-2xl border border-line p-10 text-center text-lg font-semibold">
              {status === "pending" ? "ไม่มีคำขอที่รอดำเนินการ" : "ไม่มีรายการในตัวกรองนี้"}
            </div>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-2xl bg-surface p-6">
            <h2 className="text-lg font-semibold">หลักการตรวจ</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>สลิป: ยอด วันเวลา และบัญชีปลายทางต้องตรง เช็กยอดเข้าในแอปธนาคารก่อนอนุมัติ</li>
              <li>ถอน: ชื่อบัญชีต้องตรงกับเจ้าของบัญชี ReValue</li>
              <li>โอนเงินให้เสร็จก่อน แล้วค่อยกดอนุมัติ</li>
              <li>ปฏิเสธต้องใส่เหตุผลทุกครั้ง ผู้ใช้จะเห็นเหตุผลนี้</li>
            </ul>
          </section>
          <div className="flex flex-col gap-2 rounded-2xl border border-line-strong p-5 text-sm">
            <p className="font-semibold">หน้าจำลอง · ยังไม่มีเงินจริง</p>
            <p className="text-fg-muted">
              ใช้ข้อมูลในเบราว์เซอร์นี้ รวมคำขอตัวอย่างของผู้ใช้อื่น ระบบจริงจะเปิดให้เฉพาะบัญชีผู้ดูแล และบันทึกว่าใครอนุมัติเมื่อไร
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
