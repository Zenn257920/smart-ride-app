"use client";

import { useAutoRefresh } from "@/features/notifications/use-auto-refresh";
import { useEffect, useRef, useState } from "react";
import { YangonCover } from "@/shared/layout/TripLayout";
import { AuthGuard } from "@/features/auth/guards";
import { apiFetch, asArray } from "@/shared/http";
import { fmtMMK, fmtTime } from "@/shared/format";
import { Hourglass, X, ArrowDownLeft, ArrowUpRight, Eye, EyeOff, Plus } from "lucide-react";
import { useLanguage } from "@/shared/i18n";
import { Modal } from "@/shared/layout/Modal";
import { TopupDialog } from "@/features/wallet/TopupDialog";
import type { PaymentProvider } from "@/features/wallet/payment-settings";

interface WalletTx {
  id: string;
  type?: string;
  amount?: number;
  description?: string;
  status?: string;
  createdAt?: string;
  created_at?: string;
  referenceId?: string;
  [key: string]: unknown;
}

export default function WalletPage() {
  return (
    <AuthGuard>
      <WalletInner />
    </AuthGuard>
  );
}

function WalletInner() {
  const { t } = useLanguage();
  const [masked, setMasked] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  // D8a: prepayments held for ride requests still 'open' — already out
  // of the spendable balance, shown separately so the user can tell
  // held money apart from money that is gone.
  const [heldPrepayments, setHeldPrepayments] = useState<number>(0);
  const [txs, setTxs] = useState<WalletTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [topupOpen, setTopupOpen] = useState(false);
  const [topupMethod, setTopupMethod] = useState<PaymentProvider>("KBZPay");

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawError, setWithdrawError] = useState("");
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  // A3 idempotency: one key per withdraw-dialog-open. A retry of THIS
  // withdrawal replays the stored result instead of withdrawing twice;
  // opening the dialog again mints a fresh key.
  const withdrawKeyRef = useRef("");
  useEffect(() => {
    if (withdrawOpen) withdrawKeyRef.current = crypto.randomUUID();
  }, [withdrawOpen]);

  const load = useAutoRefresh(async () => {
    try {
      const [bal, list] = await Promise.all([
        apiFetch<{ balance?: number; heldPrepayments?: number }>("/api/wallet/balance"),
        apiFetch<unknown>("/api/wallet/transactions"),
      ]);
      setBalance(typeof bal.balance === "number" ? bal.balance : ((bal as { data?: { balance?: number } }).data?.balance ?? null));
      setHeldPrepayments(typeof bal.heldPrepayments === "number" ? bal.heldPrepayments : 0);
      setTxs(asArray<WalletTx>(list));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("wallet.loadFail"));
    } finally {
      setLoading(false);
    }
  });

  const pendingTopups = txs.filter((t) => t.type === "topup" && t.status === "pending");

  async function submitWithdraw() {
    const amount = Number(withdrawAmount);
    setWithdrawError("");
    if (!amount || amount < 1000) {
      setWithdrawError(t("wallet.minWithdraw"));
      return;
    }
    if (balance != null && amount > balance) {
      setWithdrawError(t("wallet.insufficient", { balance: fmtMMK(balance) }));
      return;
    }
    setWithdrawBusy(true);
    try {
      await apiFetch("/api/wallet/withdraw", {
        method: "POST",
        headers: { "Idempotency-Key": withdrawKeyRef.current },
        body: JSON.stringify({ amount }),
      });
      setNotice(t("wallet.withdrawRequested", { amount: fmtMMK(amount) }));
      setWithdrawOpen(false);
      setWithdrawAmount("");
      await load();
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : t("wallet.withdrawFail"));
    } finally {
      setWithdrawBusy(false);
    }
  }

  return (
    <div className="sr-workspace sr-secondary">
      <YangonCover />
      <section className="sr-panel sr-body sr-wallet">
        <h1 className="page-title">{t("wallet.title")}</h1>

        {notice ? <p className="mt-4 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{notice}</p> : null}
        {error ? (
          <p role="alert" className="mt-4 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}
          </p>
        ) : null}

        <div className="sr-balance">
          <div className="sr-between">
            {t("wallet.currentBalance")}
            <button type="button" aria-label={t(masked ? "plan.show" : "plan.mask")} onClick={() => setMasked(!masked)}>
              {masked ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          <p className="mt-1 text-4xl font-medium">{masked ? "••••••" : loading ? "…" : balance != null ? fmtMMK(balance) : "—"}</p>
          {!masked && heldPrepayments > 0 ? (
            <p className="mt-2 text-sm text-mint/80">
              <Hourglass aria-hidden className="mr-1 inline h-4 w-4" />
              {t("wallet.held", { amount: fmtMMK(heldPrepayments) })}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className="btn-mint" onClick={() => setTopupOpen(true)}>
              <Plus size={18} />
              {t("wallet.topup")}
            </button>
            <button
              type="button"
              className="btn rounded-[12px] border border-mint/60 px-5 py-3.5 text-sm text-mint hover:bg-white/10"
              onClick={() => {
                setWithdrawOpen(true);
                setWithdrawError("");
              }}
            >
              <ArrowUpRight size={18} />
              {t("wallet.withdraw")}
            </button>
          </div>
        </div>

        {pendingTopups.length > 0 ? (
          <div className="mt-4 rounded-[20px] bg-mint-soft p-4 text-sm dark:bg-[#1E1E1E]">
            <p className="font-medium">
              <Hourglass aria-hidden className="mr-1 inline h-4 w-4" />
              {t("wallet.pendingTopups", { n: pendingTopups.length })}
            </p>
            <p className="mt-1 text-forest/70 dark:text-mint/70">{t("wallet.pendingTopupsSub")}</p>
          </div>
        ) : null}

        <h2 className="mt-8 text-lg font-medium text-forest dark:text-mint">{t("wallet.history")}</h2>
        <div className="mt-3">
          {txs.length === 0 ? (
            <p className="text-sm text-forest/60 dark:text-mint/60">{t("wallet.noTx")}</p>
          ) : (
            <ul className="divide-y divide-forest/5 dark:divide-mint/5">
              {txs.map((tx) => {
                const amount = tx.amount ?? 0;
                return (
                  <li key={tx.id} className="flex items-center gap-3 py-3">
                    <span className="sr-bubble">{amount >= 0 ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium capitalize">{tx.type?.replace(/_/g, " ") ?? t("wallet.txDefault")}</p>
                      <p className="truncate text-xs text-forest/60 dark:text-mint/60">
                        {tx.description ?? ""} · {fmtTime(tx.createdAt ?? tx.created_at)}
                      </p>
                      {tx.status === "pending" ? <span className="badge mt-1">{t("wallet.pendingBadge")}</span> : null}
                    </div>
                    <span
                      className={`shrink-0 text-sm font-medium ${amount >= 0 ? "text-forest dark:text-mint" : "text-red-700 dark:text-red-300"}`}
                    >
                      {amount >= 0 ? "+" : "−"}
                      {fmtMMK(Math.abs(amount))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
      {topupOpen && (
        <TopupDialog
          method={topupMethod}
          onMethodChange={setTopupMethod}
          onClose={() => setTopupOpen(false)}
          onSubmitted={load}
        />
      )}

      {withdrawOpen ? (
        <Modal label={t("wallet.withdrawTitle")}>
          <div className="card w-full max-w-sm">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-medium">{t("wallet.withdrawTitle")}</h2>
              <button
                type="button"
                onClick={() => setWithdrawOpen(false)}
                aria-label={t("common.close")}
                className="inline-flex items-center justify-center rounded-full px-2 py-1 text-forest/60 hover:bg-mint-soft dark:text-mint/60"
              >
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
              {t("wallet.available")}: {balance != null ? fmtMMK(balance) : "—"}
            </p>
            <label htmlFor="withdrawAmount" className="label mt-4">
              Amount (MMK, min 1,000)
            </label>
            <input
              id="withdrawAmount"
              className="input"
              type="number"
              min={1000}
              step={500}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder="e.g. 5000"
            />
            {withdrawError ? (
              <p role="alert" className="mt-3 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
                {withdrawError}
              </p>
            ) : null}
            <button type="button" className="btn-primary mt-5 w-full py-3.5 text-base" disabled={withdrawBusy} onClick={submitWithdraw}>
              {withdrawBusy ? t("wallet.withdrawing") : t("wallet.withdrawBtn")}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
