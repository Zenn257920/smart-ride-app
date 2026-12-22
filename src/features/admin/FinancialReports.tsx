"use client";

import { fmtMMK } from "@/shared/format";
import type { FeeSummary, LedgerRow } from "./types";

export function FeeReport({ fees }: { fees: FeeSummary | null }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-medium">App fees</h2>
      <p className="section-sub">The 5% app fee on e-wallet rides, collected into the admin wallet when the driver is paid and given back when a ride is cancelled or repriced. Cash rides pay no fee.</p>
      {fees ? (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="card">
              <p className="text-sm text-forest/60 dark:text-mint/60">Transactions</p>
              <p className="mt-1 text-xl font-semibold">{fees.count}</p>
            </div>
            <div className="card">
              <p className="text-sm text-forest/60 dark:text-mint/60">Collected</p>
              <p className="mt-1 text-xl font-semibold">{fmtMMK(fees.collected)}</p>
            </div>
            <div className="card">
              <p className="text-sm text-forest/60 dark:text-mint/60">Refunded back</p>
              <p className="mt-1 text-xl font-semibold">{fmtMMK(fees.refunded)}</p>
            </div>
          </div>
          {fees.transactions.length === 0 ? (
            <p className="mt-3 text-sm text-forest/60 dark:text-mint/60">No app-fee transactions yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-forest/10 text-left dark:border-mint/10">
                    <th className="py-2 pr-2 font-medium">Amount</th>
                    <th className="py-2 pr-2 font-medium">Description</th>
                    <th className="py-2 font-medium">When</th>
                  </tr>
                </thead>
                <tbody>
                  {fees.transactions.map((row) => (
                    <tr key={row.id} className="border-b border-forest/5 dark:border-mint/5">
                      <td className={`py-2 pr-2 font-medium ${row.amount >= 0 ? "text-forest dark:text-mint" : "text-red-700 dark:text-red-300"}`}>
                        {row.amount >= 0 ? "+" : "−"}{fmtMMK(Math.abs(row.amount))}
                      </td>
                      <td className="py-2 pr-2">{row.description}</td>
                      <td className="py-2">{row.createdAt ? new Date(row.createdAt).toLocaleString() : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm text-forest/60 dark:text-mint/60">Loading app fees…</p>
      )}
    </section>
  );
}

export function Ledger({ ledger }: { ledger: LedgerRow[] }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-medium">Ledger (latest {ledger.length})</h2>
      <p className="section-sub">Recent wallet transactions. Balance = sum of completed rows; pending top-ups do not count yet.</p>
      {ledger.length === 0 ? (
        <p className="mt-2 text-sm text-forest/60 dark:text-mint/60">No transactions yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-forest/10 text-left dark:border-mint/10">
                <th className="py-2 pr-2 font-medium">User</th>
                <th className="py-2 pr-2 font-medium">Type</th>
                <th className="py-2 pr-2 text-right font-medium">Amount</th>
                <th className="py-2 pr-2 font-medium">Status</th>
                <th className="py-2 font-medium">When</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((row) => (
                <tr key={row.id} className="border-b border-forest/5 dark:border-mint/5">
                  <td className="py-2 pr-2">{row.userName ?? row.userEmail ?? row.userId.slice(0, 8)}</td>
                  <td className="py-2 pr-2">{row.type}</td>
                  <td className={`py-2 pr-2 text-right font-medium ${row.amount >= 0 ? "text-forest dark:text-mint" : "text-red-700 dark:text-red-300"}`}>
                    {row.amount >= 0 ? "+" : "−"}{fmtMMK(Math.abs(row.amount))}
                  </td>
                  <td className="py-2 pr-2">{row.status}</td>
                  <td className="py-2">{row.createdAt ? new Date(row.createdAt).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
