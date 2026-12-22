"use client";

import { useState } from "react";
import { fmtMMK } from "@/shared/format";
import { Check } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";
import type { PaymentProvider, ReceivingAccount } from "./payment-settings";

interface PaymentStepProps {
  amount: number;
  error: string;
  method: PaymentProvider;
  account: ReceivingAccount | null;
  onBack: () => void;
  onNext: () => void;
}

export function PaymentStep({ amount, error, method, account, onBack, onNext }: PaymentStepProps) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  async function copyAccountNumber() {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.accountNumber);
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

  return (
    <>
      <p className="mt-2 text-sm text-forest/70 dark:text-mint/70">{t("wallet.step2")}</p>
      <p className="mt-3 text-sm leading-relaxed">
        {t("wallet.step2Body", { method: method, amount: fmtMMK(amount) })}
      </p>
      {account ? (
        <div className="mt-4 rounded-[16px] bg-mint-soft p-4 dark:bg-[#1E1E1E]">
          <p className="text-xs text-forest/60 dark:text-mint/60">
            {t("wallet.receivingAccount", { provider: account.provider })}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <input
              id="receivingAccountNumber"
              className="input !mt-0 flex-1 font-mono text-base font-medium tracking-wide"
              readOnly
              value={account.accountNumber}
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
            {t("wallet.accountName")}: <strong>{account.accountName}</strong>
          </p>
          <p className="mt-1 text-sm">
            {t("wallet.transferAmount")}: <strong>{fmtMMK(amount)}</strong>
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
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex gap-3">
        <button type="button" className="btn-outline flex-1 py-3.5" onClick={onBack}>
          {t("wallet.back")}
        </button>
        <button
          type="button"
          className="btn-primary flex-1 py-3.5 text-base"
          disabled={!account}
          onClick={onNext}
        >
          {t("wallet.transferred")}
        </button>
      </div>
    </>
  );
}
