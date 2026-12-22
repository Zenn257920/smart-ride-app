"use client";

import Link from "next/link";
import { Banknote } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";
import { fmtMMK, fmtNum } from "@/shared/format";
import { rideEnd, ridePassengers, rideStart, type RideLike } from "@/features/rides/ride";
import type { DashboardData } from "./dashboard";

export function DriverSummary({ data, rides, activeRides }: {
  data: DashboardData | null;
  rides: RideLike[];
  activeRides: number;
}) {
  const { t } = useLanguage();
  const balance = data?.balance;

  const stats = data?.stats ?? {};
  const earnings = data?.earnings ?? {};
  const availableSeats = rides.reduce((s, r) => s + (r.seatsAvailable ?? r.seats_available ?? 0), 0);
  const totalPassengers = rides.reduce((s, r) => s + ridePassengers(r).length, 0);
  const totalEarnings =
    earnings.total ??
    stats.totalEarnings ??
    stats.total_earnings ??
    0;

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <div className="card">
          <p className="text-sm text-forest/60 dark:text-mint/60">{t("driver.activeRides")}</p>
          <p className="mt-1 text-2xl font-medium">{stats.activeRides ?? stats.active_rides ?? activeRides}</p>
        </div>
        <div className="card">
          <p className="text-sm text-forest/60 dark:text-mint/60">{t("driver.seats")}</p>
          <p className="mt-1 text-2xl font-medium">{stats.availableSeats ?? stats.available_seats ?? availableSeats}</p>
        </div>
        <div className="card">
          <p className="text-sm text-forest/60 dark:text-mint/60">{t("driver.earnings")}</p>
          <p className="mt-1 text-2xl font-medium">{fmtMMK(totalEarnings)}</p>
        </div>
        <div className="card">
          <p className="text-sm text-forest/60 dark:text-mint/60">{t("driver.passengers")}</p>
          <p className="mt-1 text-2xl font-medium">
            {fmtNum(stats.totalPassengers ?? stats.total_passengers ?? totalPassengers)}
          </p>
        </div>
      </div>

      {(data?.cashToCollect?.total ?? 0) > 0 ? (
        <div className="card mt-6 border-2 border-forest/20 dark:border-mint/25">
          <h2 className="flex items-center gap-2 text-lg font-medium">
            <Banknote aria-hidden className="h-5 w-5" />
            {t("driver.cashTitle")}
          </h2>
          <p className="mt-1 text-2xl font-medium">{fmtMMK(data?.cashToCollect?.total ?? 0)}</p>
          <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">{t("driver.cashSub")}</p>
          <dl className="mt-3 space-y-1.5 text-sm">
            {(data?.cashToCollect?.byRide ?? []).map((row) => {
              const ride = rides.find((r) => r.id === row.rideId);
              return (
                <div key={row.rideId} className="flex justify-between gap-3">
                  <dt className="min-w-0">
                    {ride ? `${rideStart(ride)} → ${rideEnd(ride)}` : row.rideId}
                    {ride?.status
                      ? ` · ${ride.status === "completed" ? t("driver.cashCompleted") : t("driver.cashConfirmed")}`
                      : ""}
                    {` · ${t("driver.cashRiders", { n: row.count })}`}
                  </dt>
                  <dd className="shrink-0 font-medium">{fmtMMK(row.amount)}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-5">
        <div className="card">
          <h2 className="text-lg font-medium">{t("driver.earnSummary")}</h2>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt>{t("driver.baseFares")}</dt>
              <dd>{fmtMMK(earnings.base ?? 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>{t("driver.bonus")}</dt>
              <dd>{fmtMMK(earnings.bonus ?? 0)}</dd>
            </div>
            <div className="flex justify-between border-t border-forest/10 pt-1.5 font-medium dark:border-mint/10">
              <dt>{t("driver.estimatedTotal")}</dt>
              <dd>{fmtMMK(totalEarnings)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>{t("driver.rides")}</dt>
              <dd>{fmtNum(earnings.rideCount ?? rides.length)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>{t("driver.passengers")}</dt>
              <dd>{fmtNum(earnings.passengerCount ?? totalPassengers)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm">
            {t("driver.walletBalance")} <span className="font-medium">{balance != null ? fmtMMK(balance) : "—"}</span>
          </p>
          <Link href="/wallet" className="btn-outline mt-3">
            {t("driver.openWallet")}
          </Link>
        </div>
      </div>
    </>
  );
}
