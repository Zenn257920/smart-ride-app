"use client";

import { useEffect, useRef, useState } from "react";
import { YangonCover } from "@/components/TripLayout";
import AuthGuard from "@/components/AuthGuard";
import { apiFetch, asArray, fmtMMK, fmtTime, type WalletTx } from "@/lib/api";
import { MAX_PROOF_IMAGE_BASE64_CHARS } from "@/lib/payment-settings";
import { Camera, Check, Hourglass, X, ArrowDownLeft, ArrowUpRight, Eye, EyeOff, Plus } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

// Feature A — guided manual top-up (2026-11-23):
//   Step 1: amount + provider (a provider with no enabled receiving
//     account shows as unavailable — nothing is hardcoded).
//   Step 2: the admin-configured receiving account (number + name)
//     with a copy button + the exact amount + Burmese instructions.
//   Step 3: transaction ID (required) + receipt screenshot (optional).
//   Step 4: pending — the admin confirms it, as before.
type TopupStep = 1 | 2 | 3 | 4;

interface ReceivingAccount {
  provider: string;
  accountNumber: string;
  accountName: string;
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
  const [topupStep, setTopupStep] = useState<TopupStep>(1);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupMethod, setTopupMethod] = useState<"KBZPay" | "WavePay">("KBZPay");
  const [topupPhone, setTopupPhone] = useState("");
  const [topupError, setTopupError] = useState("");
  const [topupBusy, setTopupBusy] = useState(false);
  // Feature A: receiving accounts from GET /api/payment-settings
  // (enabled rows only). Loaded when the modal opens.
  const [paySettings, setPaySettings] = useState<ReceivingAccount[] | null>(null);
  const [paySettingsError, setPaySettingsError] = useState("");
  const [topupTxnId, setTopupTxnId] = useState("");
  const [topupProof, setTopupProof] = useState("");
  const [topupProofName, setTopupProofName] = useState("");
  const [copied, setCopied] = useState(false);
  const proofInputRef = useRef<HTMLInputElement>(null);

  const receivingAccount = paySettings?.find((s) => s.provider === topupMethod) ?? null;
  const isMethodAvailable = receivingAccount != null;

  async function loadPaySettings() {
    setPaySettings(null);
    setPaySettingsError("");
    try {
      const data = await apiFetch<{ settings?: ReceivingAccount[] }>("/api/payment-settings");
      const settings = data.settings ?? [];
      setPaySettings(settings);
      // Prefer a provider that is actually available.
      if (!settings.some((s) => s.provider === topupMethod) && settings.length > 0) {
        setTopupMethod(settings[0].provider as "KBZPay" | "WavePay");
      }
    } catch (e) {
      setPaySettingsError(e instanceof Error ? e.message : t("wallet.loadAccountsFail"));
    }
  }

  function openTopup() {
    setTopupOpen(true);
    setTopupStep(1);
    setTopupError("");
    setTopupTxnId("");
    setTopupProof("");
    setTopupProofName("");
    setCopied(false);
    loadPaySettings();
  }

  function closeTopup() {
    setTopupOpen(false);
    setTopupAmount("");
    setTopupPhone("");
    setTopupTxnId("");
    setTopupProof("");
    setTopupProofName("");
    setTopupStep(1);
  }

  async function copyAccountNumber() {
    if (!receivingAccount) return;
    try {
      await navigator.clipboard.writeText(receivingAccount.accountNumber);
    } catch {
      // Clipboard API unavailable (older WebView): fall back to a
      // selectable input the user can long-press to copy.
      const input = document.getElementById("receivingAccountNumber") as HTMLInputElement | null;
      input?.focus();
      input?.select();
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function onProofFile(file: File | undefined) {
    setTopupError("");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setTopupError(t("wallet.proofImageOnly"));
      return;
    }
    if (file.size > 1024 * 1024) {
      setTopupError(t("wallet.proofTooBig"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      if (dataUrl.length > MAX_PROOF_IMAGE_BASE64_CHARS + 30) {
        setTopupError(t("wallet.proofTooBig"));
        return;
      }
      setTopupProof(dataUrl);
      setTopupProofName(file.name);
    };
    reader.onerror = () => setTopupError(t("wallet.proofReadFail"));
    reader.readAsDataURL(file);
  }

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

  async function load() {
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
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendingTopups = txs.filter((t) => t.type === "topup" && t.status === "pending");

  async function submitTopup() {
    const amount = Number(topupAmount);
    setTopupError("");
    if (!amount || amount < 1000) {
      setTopupError(t("wallet.minTopup"));
      return;
    }
    if (!topupTxnId.trim()) {
      setTopupError(t("wallet.txnIdRequired"));
      return;
    }
    setTopupBusy(true);
    try {
      await apiFetch("/api/wallet/topup", {
        method: "POST",
        body: JSON.stringify({
          amount,
          method: topupMethod,
          phone: topupPhone,
          transactionId: topupTxnId.trim(),
          proofImageBase64: topupProof || undefined,
        }),
      });
      setTopupStep(4);
      await load();
    } catch (err) {
      setTopupError(err instanceof Error ? err.message : t("wallet.topupFail"));
    } finally {
      setTopupBusy(false);
    }
  }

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
            <button type="button" className="btn-mint" onClick={openTopup}>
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
      {topupOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-forest/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("wallet.topupTitle")}
        >
          <div className="card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-b-none p-6 sm:rounded-b-[20px]">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-medium">{t("wallet.topupTitle")}</h2>
              <button
                type="button"
                onClick={closeTopup}
                aria-label={t("common.close")}
                className="inline-flex items-center justify-center rounded-full px-2 py-1 text-forest/60 hover:bg-mint-soft dark:text-mint/60"
              >
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>

            {topupStep === 1 ? (
              <>
                <p className="mt-2 text-sm text-forest/70 dark:text-mint/70">{t("wallet.step1")}</p>
                <label htmlFor="topupAmount" className="label mt-4">
                  Amount (MMK, min 1,000)
                </label>
                <input
                  id="topupAmount"
                  className="input"
                  type="number"
                  min={1000}
                  step={500}
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  placeholder="e.g. 10000"
                />
                {paySettings === null && !paySettingsError ? (
                  <p className="mt-3 text-sm text-forest/60 dark:text-mint/60">{t("wallet.loadingAccounts")}</p>
                ) : null}
                {paySettingsError ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
                  >
                    {paySettingsError}{" "}
                    <button type="button" className="underline" onClick={loadPaySettings}>
                      {t("wallet.retry")}
                    </button>
                  </p>
                ) : null}
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {(["KBZPay", "WavePay"] as const).map((m) => {
                    const available = paySettings?.some((s) => s.provider === m) ?? false;
                    const disabled = paySettings !== null && !available;
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={disabled}
                        onClick={() => setTopupMethod(m)}
                        aria-pressed={topupMethod === m}
                        className={`rounded-[12px] border-2 p-3 text-left ${topupMethod === m && !disabled ? "border-forest bg-mint-soft dark:border-mint dark:bg-[#1E1E1E]" : "border-forest/15 dark:border-mint/15"} ${disabled ? "opacity-50" : ""}`}
                      >
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <span
                            aria-hidden
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                              m === "KBZPay" ? "bg-[#1d4ed8] text-white" : "bg-[#ffc800] text-[#3d2c00]"
                            }`}
                          >
                            {m === "KBZPay" ? "K" : "W"}
                          </span>
                          {m}
                        </span>
                        <span className="mt-1 block text-xs text-forest/60 dark:text-mint/60">
                          {paySettings === null ? "Mobile payment" : disabled ? t("wallet.methodUnavailable") : "Mobile payment"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <label htmlFor="topupPhone" className="label mt-4">
                  {t("wallet.yourPhone", { method: topupMethod })}
                </label>
                <input
                  id="topupPhone"
                  className="input"
                  type="tel"
                  value={topupPhone}
                  onChange={(e) => setTopupPhone(e.target.value)}
                  placeholder="09xxxxxxxxx"
                />
                {topupError ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
                  >
                    {topupError}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn-primary mt-5 w-full py-3.5 text-base"
                  disabled={paySettings === null}
                  onClick={() => {
                    const amount = Number(topupAmount);
                    if (!amount || amount < 1000) {
                      setTopupError(t("wallet.minTopup"));
                      return;
                    }
                    if (!isMethodAvailable) {
                      setTopupError(t("wallet.methodUnavailableFull"));
                      return;
                    }
                    setTopupError("");
                    setTopupStep(2);
                  }}
                >
                  {t("wallet.continue")}
                </button>
              </>
            ) : topupStep === 2 ? (
              <>
                <p className="mt-2 text-sm text-forest/70 dark:text-mint/70">{t("wallet.step2")}</p>
                <p className="mt-3 text-sm leading-relaxed">
                  {t("wallet.step2Body", { method: topupMethod, amount: fmtMMK(Number(topupAmount)) })}
                </p>
                {receivingAccount ? (
                  <div className="mt-4 rounded-[16px] bg-mint-soft p-4 dark:bg-[#1E1E1E]">
                    <p className="text-xs text-forest/60 dark:text-mint/60">
                      {t("wallet.receivingAccount", { provider: receivingAccount.provider })}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        id="receivingAccountNumber"
                        className="input !mt-0 flex-1 font-mono text-base font-medium tracking-wide"
                        readOnly
                        value={receivingAccount.accountNumber}
                        aria-label="Receiving account number"
                        onFocus={(e) => e.target.select()}
                      />
                      <button type="button" className="btn-primary shrink-0 !px-4 !py-2.5 text-sm" onClick={copyAccountNumber}>
                        {copied ? (
                          <>
                            <Check aria-hidden className="mr-1 inline h-4 w-4" />
                            {t("wallet.copied")}
                          </>
                        ) : (
                          t("wallet.copy")
                        )}
                      </button>
                    </div>
                    <p className="mt-2 text-sm">
                      {t("wallet.accountName")}: <strong>{receivingAccount.accountName}</strong>
                    </p>
                    <p className="mt-1 text-sm">
                      {t("wallet.transferAmount")}: <strong>{fmtMMK(Number(topupAmount))}</strong>
                    </p>
                  </div>
                ) : (
                  <p
                    role="alert"
                    className="mt-3 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
                  >
                    {t("wallet.noReceivingAccount")}
                  </p>
                )}
                {topupError ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
                  >
                    {topupError}
                  </p>
                ) : null}
                <div className="mt-5 flex gap-3">
                  <button type="button" className="btn-outline flex-1 py-3.5" onClick={() => setTopupStep(1)}>
                    {t("wallet.back")}
                  </button>
                  <button
                    type="button"
                    className="btn-primary flex-1 py-3.5 text-base"
                    disabled={!receivingAccount}
                    onClick={() => setTopupStep(3)}
                  >
                    {t("wallet.transferred")}
                  </button>
                </div>
              </>
            ) : topupStep === 3 ? (
              <>
                <p className="mt-2 text-sm text-forest/70 dark:text-mint/70">{t("wallet.step3")}</p>
                <dl className="mt-4 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt>{t("wallet.amount")}</dt>
                    <dd className="font-medium">{fmtMMK(Number(topupAmount))}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{t("wallet.method")}</dt>
                    <dd>{topupMethod}</dd>
                  </div>
                  {receivingAccount ? (
                    <div className="flex justify-between">
                      <dt>{t("wallet.toAccount")}</dt>
                      <dd>
                        {receivingAccount.accountNumber} ({receivingAccount.accountName})
                      </dd>
                    </div>
                  ) : null}
                </dl>
                <label htmlFor="topupTxnId" className="label mt-4">
                  {t("wallet.txnIdLabel")}
                </label>
                <input
                  id="topupTxnId"
                  className="input"
                  type="text"
                  autoComplete="off"
                  value={topupTxnId}
                  onChange={(e) => setTopupTxnId(e.target.value)}
                  placeholder="e.g. KBZ123456789"
                />
                <p className="mt-1 text-xs text-forest/60 dark:text-mint/60">{t("wallet.txnIdHint", { method: topupMethod })}</p>
                <label className="label mt-4">{t("wallet.proofLabel")}</label>
                <input
                  ref={proofInputRef}
                  className="hidden"
                  type="file"
                  accept="image/*"
                  onChange={(e) => onProofFile(e.target.files?.[0])}
                />
                {topupProof ? (
                  <div className="mt-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={topupProof}
                      alt="Receipt screenshot preview"
                      className="max-h-48 w-full rounded-[12px] border border-forest/15 object-contain dark:border-mint/15"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-forest/60 dark:text-mint/60">{topupProofName}</p>
                      <button
                        type="button"
                        className="shrink-0 text-xs text-red-700 underline dark:text-red-300"
                        onClick={() => {
                          setTopupProof("");
                          setTopupProofName("");
                          if (proofInputRef.current) proofInputRef.current.value = "";
                        }}
                      >
                        {t("wallet.removeProof")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="btn-outline mt-2 w-full py-3.5" onClick={() => proofInputRef.current?.click()}>
                    <Camera aria-hidden className="mr-1.5 inline h-4 w-4" />
                    {t("wallet.chooseProof")}
                  </button>
                )}
                {topupError ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
                  >
                    {topupError}
                  </p>
                ) : null}
                <div className="mt-5 flex gap-3">
                  <button type="button" className="btn-outline flex-1 py-3.5" onClick={() => setTopupStep(2)}>
                    {t("wallet.back")}
                  </button>
                  <button type="button" className="btn-primary flex-1 py-3.5 text-base" disabled={topupBusy} onClick={submitTopup}>
                    {topupBusy ? t("wallet.submitting") : t("wallet.submitTopup")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <Hourglass aria-hidden className="mt-2 h-10 w-10 text-forest dark:text-mint" />
                <h3 className="mt-2 text-lg font-medium">{t("wallet.topupDoneTitle")}</h3>
                <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                  {t("wallet.topupDoneBody", { amount: fmtMMK(Number(topupAmount)), method: topupMethod })}
                </p>
                <button type="button" className="btn-primary mt-5 w-full py-3.5 text-base" onClick={closeTopup}>
                  {t("wallet.done")}
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {withdrawOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("wallet.withdrawTitle")}
        >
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
        </div>
      ) : null}
    </div>
  );
}
