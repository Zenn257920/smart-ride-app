"use client";

import { useLanguage } from "@/shared/i18n";
import { fmtMMK, fmtTime } from "@/shared/format";
import type { RideRequestLike } from "./request";

interface RequestCardProps {
  request: RideRequestLike;
  badge: React.ReactNode;
  children: React.ReactNode;
  variant?: "offer" | "request" | "search";
}

export function RequestCard({ request: req, badge, children, variant = "offer" }: RequestCardProps) {
  const { t } = useLanguage();
  const search = variant === "search";
  const fallbackCount = search ? req.memberCount : variant === "request" ? req.passengerCount : undefined;
  const riders = req.passengers?.length || fallbackCount || 1;

  return (
    <article className="card">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 font-medium">
          {req.startLabel ?? req.start_label} → {req.endLabel ?? req.end_label}
        </p>
        <span className="badge shrink-0">{badge}</span>
      </div>
      <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
        {fmtTime(req.departureTime ?? req.departure_time)} · {req.passengerName ?? req.passenger_name ?? "Passenger"} ·{" "}
        {t(search ? "find.riders" : "req.riders", { n: riders })}
        {search && req.seatsLeft != null ? ` · ${t("card.seatsLeft", { n: req.seatsLeft })}` : ""}
      </p>
      <p className="mt-2 text-sm">
        {t(search ? "find.estimated" : "req.estimated")}: <span className="font-medium">{fmtMMK(req.estimatedPrice ?? req.estimated_price)}</span>
        {variant === "request" && (req.prepaidAmount ?? req.prepaid_amount)
          ? ` · ${t("req.prepaid", { amount: fmtMMK(req.prepaidAmount ?? req.prepaid_amount) })}`
          : ""}
      </p>
      {children}
    </article>
  );
}
