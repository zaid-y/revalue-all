"use client";

import Link from "next/link";
import { useState } from "react";
import Breadcrumb from "@/components/Breadcrumb";
import { CoinIcon, TestModeNote, TxRow, WalletRules } from "@/components/WalletParts";
import { resetDemo, useWallet } from "@/lib/wallet";
import { COIN, COINS_PER_BAHT, formatCoins, formatMoney, WITHDRAW } from "@/lib/walletRules";

const FILTERS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "topup", label: "เติม" },
  { key: "withdraw", label: "ถอน" },
  { key: "pending", label: "รอดำเนินการ" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

export default function WalletPage() {
  const { mine, balance, ready } = useWallet();
  const [filter, setFilter] = useState<Filter>("all");
  const [confirmReset, setConfirmReset] = useState(false);

  const shown = mine.filter((t) =>
    filter === "all" ? true : filter === "pending" ? t.status === "pending" : t.kind === filter,
  );
  const canWithdraw = balance.available >= WITHDRAW.minCoins;

  return (
    <main className="page-width flex flex-col gap-8 pt-8 pb-16">
      <div className="flex flex-col gap-2">
        <Breadcrumb items={[{ label: `กระเป๋า${COIN}` }]} />
        <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">กระเป๋า{COIN}</h1>
      </div>

      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-8">
          {/* Balance */}
          <section aria-labelledby="balance-title" className="flex flex-col gap-6 rounded-3xl bg-inverse p-6 text-on-inverse sm:p-8">
            <div className="flex flex-col gap-2">
              <h2 id="balance-title" className="flex items-center gap-2 text-base font-medium text-on-inverse/80">
                <CoinIcon className="text-accent" />
                {COIN}ที่ใช้ได้
              </h2>
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1" aria-live="polite">
                <span className="font-anton text-6xl leading-none tabular-nums">{ready ? formatCoins(balance.available) : "–"}</span>
                <span className="text-xl font-semibold">{COIN}</span>
              </p>
              <p className="text-sm text-on-inverse/80">
                ≈ ฿{ready ? formatMoney(balance.available / COINS_PER_BAHT) : "–"} · 1 บาท = 1 {COIN}
              </p>
            </div>

            {ready && (balance.pendingIn > 0 || balance.pendingOut > 0) && (
              <ul className="flex flex-wrap gap-x-8 gap-y-2 border-t border-on-inverse/25 pt-4 text-sm">
                {balance.pendingIn > 0 && (
                  <li>
                    <span className="text-on-inverse/80">รอตรวจสลิป </span>
                    <span className="font-semibold tabular-nums">
                      +{formatCoins(balance.pendingIn)} {COIN}
                    </span>
                  </li>
                )}
                {balance.pendingOut > 0 && (
                  <li>
                    <span className="text-on-inverse/80">กำลังถอน (กันไว้แล้ว) </span>
                    <span className="font-semibold tabular-nums">
                      −{formatCoins(balance.pendingOut)} {COIN}
                    </span>
                  </li>
                )}
              </ul>
            )}

            <div className="flex flex-wrap gap-3">
              <Link
                href="/wallet/topup"
                className="inline-flex min-h-12 flex-[1_1_160px] items-center justify-center gap-2 rounded-full bg-page px-6 font-semibold text-fg hover:opacity-80"
              >
                เติม{COIN}
              </Link>
              <Link
                href="/wallet/withdraw"
                className="inline-flex min-h-12 flex-[1_1_160px] items-center justify-center gap-2 rounded-full border-[1.5px] border-on-inverse px-6 font-semibold text-on-inverse hover:bg-on-inverse hover:text-fg"
              >
                ถอนเป็นเงินสด
              </Link>
            </div>
            {ready && !canWithdraw && (
              <p className="-mt-2 text-sm text-on-inverse/80">
                ถอนได้เมื่อมีอย่างน้อย {formatCoins(WITHDRAW.minCoins)} {COIN}
              </p>
            )}
          </section>

          {/* History */}
          <section aria-labelledby="history-title" className="flex flex-col gap-4">
            <h2 id="history-title" className="text-2xl font-semibold">
              ประวัติรายการ
            </h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="กรองรายการ">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  className={`${filter === f.key ? "btn-solid" : "btn-outline"} min-h-10 px-4 text-sm`}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {!ready ? (
              <div className="min-h-40" />
            ) : shown.length ? (
              <ul className="rounded-2xl border border-line px-5">
                {shown.map((tx) => (
                  <TxRow key={tx.id} tx={tx} />
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-line p-10 text-center">
                <p className="text-lg font-semibold">{mine.length ? "ไม่มีรายการในตัวกรองนี้" : "ยังไม่มีรายการ"}</p>
                {mine.length ? (
                  <button type="button" className="btn-outline" onClick={() => setFilter("all")}>
                    ดูทั้งหมด
                  </button>
                ) : (
                  <>
                    <p className="text-fg-muted">เติม{COIN}ครั้งแรกเพื่อใช้ซื้อของบน ReValue</p>
                    <Link href="/wallet/topup" className="btn-solid">
                      เติม{COIN}ครั้งแรก
                    </Link>
                  </>
                )}
              </div>
            )}
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <WalletRules />
          <TestModeNote>
            {confirmReset ? (
              <div className="flex flex-col gap-3 pt-2">
                <p className="font-semibold">ลบประวัติและยอด{COIN}จำลองทั้งหมดในเบราว์เซอร์นี้?</p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="btn-solid min-h-10 px-4 text-sm"
                    onClick={() => {
                      resetDemo();
                      setConfirmReset(false);
                    }}
                  >
                    ล้างข้อมูล
                  </button>
                  <button type="button" className="btn-outline min-h-10 px-4 text-sm" onClick={() => setConfirmReset(false)}>
                    ยกเลิก
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="btn-outline mt-2 min-h-10 self-start px-4 text-sm" onClick={() => setConfirmReset(true)}>
                ล้างข้อมูลจำลอง
              </button>
            )}
          </TestModeNote>
        </aside>
      </div>
    </main>
  );
}
