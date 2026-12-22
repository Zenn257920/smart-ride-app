"use client";

import { fmtMMK, fmtTime } from "@/shared/format";
import { X } from "lucide-react";
import type { RequestReceiptData } from "./receipt";
import { useLanguage } from "@/shared/i18n/i18n";

interface RequestReceiptProps {
  receipt: RequestReceiptData;
  /** e.g. go to /ride-requests (find-ride) or switch to the Mine tab. */
  onViewRequest: () => void;
  onClose: () => void;
}

/**
 * Payment receipt shown after creating or joining a ride request.
 *
 * Until now the UI showed one generic line and discarded the join /
 * create response, so the user never saw what was paid. This modal
 * shows the share breakdown, the wallet balance before and after the
 * prepayment, how many riders share now, and what happens next
 * (driver accept -> confirmed; no driver by departure -> full refund;
 * more joiners -> share drops + refund). Amounts only — no phone
 * numbers (C2).
 */
export default function RequestReceipt({
  receipt,
  onViewRequest,
  onClose,
}: RequestReceiptProps) {
  const { t } = useLanguage();
  const title =
    receipt.kind === "join"
      ? t("receipt.joinedTitle")
      : t("receipt.createdTitle");
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-forest/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-b-none p-6 sm:rounded-b-[20px]">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-medium">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="inline-flex items-center justify-center rounded-full px-2 py-1 text-forest/60 hover:bg-mint-soft dark:text-mint/60"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 font-medium">
          {receipt.startLabel} → {receipt.endLabel}
        </p>
        <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
          {fmtTime(receipt.departureTime)} · {t("receipt.ridersSharing", { n: receipt.memberCount })}
        </p>

        <div className="mt-4 space-y-2 rounded-[12px] bg-mint-soft p-4 text-sm dark:bg-[#1E1E1E]">
          <div className="flex justify-between gap-3">
            <span className="text-forest/70 dark:text-mint/70">{t("receipt.fare")}</span>
            <span className="font-medium">{fmtMMK(receipt.fareShare)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-forest/70 dark:text-mint/70">
              {t("receipt.appFee")}
            </span>
            <span className="font-medium">{fmtMMK(receipt.appFee)}</span>
          </div>
          <div className="flex justify-between gap-3 border-t border-forest/10 pt-2 dark:border-mint/10">
            <span className="font-medium">{t("receipt.totalPaid")}</span>
            <span className="font-medium">{fmtMMK(receipt.totalPaid)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-forest/70 dark:text-mint/70">
              {t("receipt.walletBefore")}
            </span>
            <span>{fmtMMK(receipt.balanceBefore)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-forest/70 dark:text-mint/70">
              {t("receipt.walletAfter")}
            </span>
            <span>{fmtMMK(receipt.balanceAfter)}</span>
          </div>
        </div>

        <p className="mt-4 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">
          {t("receipt.waiting")}
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-forest/70 dark:text-mint/70">
          <li>{t("receipt.note1")}</li>
          <li>{t("receipt.note2")}</li>
          <li>{t("receipt.note3")}</li>
        </ul>

        <div className="mt-5 flex gap-3">
          <button type="button" className="btn-outline flex-1 py-3.5" onClick={onClose}>
            {t("receipt.close")}
          </button>
          <button
            type="button"
            className="btn-primary flex-1 py-3.5 text-base"
            onClick={onViewRequest}
          >
            {t("receipt.viewRequest")}
          </button>
        </div>
      </div>
    </div>
  );
}
