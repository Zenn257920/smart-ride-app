"use client";

import Link from "next/link";
import { fmtMMK, fmtTime } from "@/shared/format";
import {
  rideCar,
  rideDriverName,
  rideEnd,
  ridePlate,
  rideSeatsAvailable,
  rideSeatsTotal,
  rideStart,
  rideTime,
  rideTotal,
  rideTripStatus,
  type BookingLike,
  type RideLike,
} from "./ride";
import { MapPin, Navigation } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";

export function UpcomingBookingCard({ booking }: { booking: BookingLike }) {
  const { t } = useLanguage();
  const ride = booking.ride as RideLike | undefined;
  const trip = ride ? rideTripStatus(ride) : "scheduled";
  return (
    <div className="card !p-0 overflow-hidden">
      <div className="flex items-center justify-between gap-3 bg-forest px-5 py-3">
        <span className="text-sm font-medium text-mint">
          {trip === "started" ? t("dash.ongoing") : trip === "arrived" ? t("dash.statusArrived") : t("dash.upcoming")}
        </span>
        <span className="text-sm text-mint/80">{fmtTime(ride ? rideTime(ride) : (booking.departureTime ?? booking.departure_time))}</span>
      </div>
      <div className="p-5">
        <div className="flex items-start gap-2.5">
          <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-forest dark:text-mint" />
          <div className="min-w-0">
            <p className="truncate font-medium text-forest dark:text-mint">
              {ride ? `${rideStart(ride)} → ${rideEnd(ride)}` : "—"}
            </p>
            {ride ? (
              <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                {t("dash.driver")}: {rideDriverName(ride)} · {rideCar(ride)}{ridePlate(ride) ? ` · ${ridePlate(ride)}` : ""}
              </p>
            ) : null}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href="/my-rides" className="btn-primary flex-1 py-3 text-base sm:flex-none sm:px-8">
            <Navigation aria-hidden className="h-4 w-4" /> {t("dash.track")}
          </Link>
          {booking.status === "completed" ? (
            <Link href="/my-rides" className="btn-outline flex-1 py-3 sm:flex-none">{t("dash.rateDriver")}</Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function UpcomingOfferCard({ ride }: { ride: RideLike }) {
  const { t } = useLanguage();
  const trip = rideTripStatus(ride);
  return (
    <div className="card !p-0 overflow-hidden">
      <div className="flex items-center justify-between gap-3 bg-forest px-5 py-3">
        <span className="text-sm font-medium text-mint">
          {trip === "started" ? t("dash.ongoing") : trip === "arrived" ? t("dash.statusArrived") : t("dash.nextOffer")}
        </span>
        <span className="text-sm text-mint/80">{fmtTime(rideTime(ride))}</span>
      </div>
      <div className="p-5">
        <div className="flex items-start gap-2.5">
          <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-forest dark:text-mint" />
          <div className="min-w-0">
            <p className="truncate font-medium text-forest dark:text-mint">
              {rideStart(ride)} → {rideEnd(ride)}
            </p>
            <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
              {rideSeatsAvailable(ride) != null ? `${t("card.seatsLeft", { n: rideSeatsAvailable(ride) ?? 0 })}${rideSeatsTotal(ride) != null ? ` / ${rideSeatsTotal(ride)}` : ""} · ` : ""}
              {rideTotal(ride) != null ? fmtMMK(rideTotal(ride)) : ""}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <Link href="/driver/dashboard" className="btn-primary py-3 text-base sm:px-8">{t("dash.quickDriver")}</Link>
        </div>
      </div>
    </div>
  );
}
