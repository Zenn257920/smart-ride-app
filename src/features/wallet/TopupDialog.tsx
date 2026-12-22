"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/shared/http";
import { fmtMMK } from "@/shared/format";
import {
  MAX_PROOF_IMAGE_BASE64_CHARS,
  MAX_PROOF_IMAGE_BYTES,
  MIN_TOPUP_AMOUNT,
  PAYMENT_PROVIDERS,
  type PaymentProvider,
  type ReceivingAccount,
} from "./payment-settings";
import { Camera, Hourglass, X } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";
import { PaymentStep } from "./PaymentStep";

type TopupStep = 1 | 2 | 3 | 4;

interface TopupDialogProps {
  method: PaymentProvider;
  onMethodChange: (method: PaymentProvider) => void;
  onClose: () => void;
  onSubmitted: () => Promise<unknown>;
}

export function TopupDialog({
  method: topupMethod,
  onMethodChange: setTopupMethod,
  onClose: closeTopup,
  onSubmitted,
}: TopupDialogProps) {
  const { t } = useLanguage();
  const [topupStep, setTopupStep] = useState<TopupStep>(1);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupPhone, setTopupPhone] = useState("");
  const [topupError, setTopupError] = useState("");
  const [topupBusy, setTopupBusy] = useState(false);
  const [paySettings, setPaySettings] = useState<ReceivingAccount[] | null>(null);
  const [paySettingsError, setPaySettingsError] = useState("");
  const [topupTxnId, setTopupTxnId] = useState("");
  const [topupProof, setTopupProof] = useState("");
  const [topupProofName, setTopupProofName] = useState("");
  const proofInputRef = useRef<HTMLInputElement>(null);

  const receivingAccount = paySettings?.find((s) => s.provider === topupMethod) ?? null;
  const isMethodAvailable = receivingAccount != null;

  const loadPaySettings = useCallback(async () => {
    setPaySettings(null);
    setPaySettingsError("");
    try {
      const data = await apiFetch<{ settings?: ReceivingAccount[] }>("/api/payment-settings");
      setPaySettings(data.settings ?? []);
    } catch (error) {
      setPaySettingsError(error instanceof Error ? error.message : t("wallet.loadAccountsFail"));
    }
  }, [t]);

  useEffect(() => {
    void loadPaySettings();
  }, [loadPaySettings]);

  useEffect(() => {
    if (paySettings?.length && !isMethodAvailable) {
      setTopupMethod(paySettings[0].provider);
    }
  }, [paySettings, isMethodAvailable, setTopupMethod]);

  function onProofFile(file: File | undefined) {
    setTopupError("");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setTopupError(t("wallet.proofImageOnly"));
      return;
    }
    if (file.size > MAX_PROOF_IMAGE_BYTES) {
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

  async function submitTopup() {
    const amount = Number(topupAmount);
    setTopupError("");
    if (!amount || amount < MIN_TOPUP_AMOUNT) {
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
      await onSubmitted();
    } catch (err) {
      setTopupError(err instanceof Error ? err.message : t("wallet.topupFail"));
    } finally {
      setTopupBusy(false);
    }
  }

  return (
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
              min={MIN_TOPUP_AMOUNT}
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
              {PAYMENT_PROVIDERS.map((m) => {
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
                      {disabled ? t("wallet.methodUnavailable") : "Mobile payment"}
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
                if (!amount || amount < MIN_TOPUP_AMOUNT) {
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
          <PaymentStep
            error={topupError}
            amount={Number(topupAmount)}
            method={topupMethod}
            account={receivingAccount}
            onBack={() => setTopupStep(1)}
            onNext={() => setTopupStep(3)}
          />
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
  );
}
