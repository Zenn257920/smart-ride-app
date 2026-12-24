"use client";

import { Banknote, Check, CreditCard, Phone, Star } from "lucide-react";
import { fmtMMK, fmtTime } from "@/shared/format";
import {
  rideCar,
  rideDriverName,
  rideDriverPhone,
  rideEnd,
  ridePassengers,
  ridePlate,
  rideStart,
  rideTime,
  rideTripStatus,
  type BookingLike,
  type RideLike,
} from "./ride";
import { useLanguage } from "@/shared/i18n";
import { LiveTripView } from "./LiveTripView";

function tripStatusLabel(status: string, t: (key: string) => string): string {
  if (status === "started") return t("rides.statusStarted");
  if (status === "arrived") return t("rides.statusArrived");
  return t("rides.statusScheduled");
}

interface BookingCardProps {
  booking: BookingLike;
  rating?: { average: number; count: number };
  onCancel: () => void;
  onRate: () => void;
}

export function BookingCard({ booking, rating, onCancel, onRate }: BookingCardProps) {
  const { t } = useLanguage();
  const ride = booking.ride;
  const cancellable = booking.status === "confirmed";
  const rateable = booking.status === "confirmed" || booking.status === "completed";

  return (
    <article className="card">
      <p className="font-medium">{ride ? `${rideStart(ride)} → ${rideEnd(ride)}` : `Booking ${booking.id.slice(0, 8)}`}</p>
      <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
        {ride
          ? `${rideDriverName(ride)} · ${rideCar(ride)} ${ridePlate(ride)} · ${fmtTime(rideTime(ride))}`
          : fmtTime(booking.departureTime ?? booking.departure_time)}
      </p>
      {rating ? (
        <p className="mt-1 text-sm">
          {t("rides.driverRating")}: <Star aria-hidden className="mr-0.5 inline h-4 w-4 fill-current" />
          {rating.average.toFixed(1)} {t("rides.ratingsCount", { n: rating.count })}
        </p>
      ) : null}
      {/* D3: the driver's phone, shown only for a confirmed /
        completed booking — the server drops the key
        otherwise. */}
      {ride && rideDriverPhone(ride) ? (
        <p className="mt-2 text-sm">
          {t("rides.driverPhone")}:{" "}
          <a href={`tel:${rideDriverPhone(ride)}`} className="font-medium underline">
            <Phone aria-hidden className="mr-0.5 inline h-3.5 w-3.5" /> {rideDriverPhone(ride)}
          </a>
        </p>
      ) : null}
      {ride && booking.status === "confirmed" ? (
        <p className="mt-1 text-sm">
          {t("rides.tripStatus")}: {tripStatusLabel(rideTripStatus(ride), t)}
        </p>
      ) : null}
      {/* D4: live tracking while the trip is under way. */}
      {ride && booking.status === "confirmed" && (rideTripStatus(ride) === "started" || rideTripStatus(ride) === "arrived") ? (
        <LiveTripView key={ride.id} rideId={ride.id} />
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <p>
          {t("rides.fare")}: {fmtMMK(booking.fareShare ?? booking.fare_share)}
        </p>
        <p>
          {t("rides.appFee")}: {fmtMMK(booking.appFee ?? booking.app_fee)}
        </p>
        <p>
          {t("rides.total")}: <span className="font-medium">{fmtMMK(booking.totalPrice ?? booking.total_price)}</span>
        </p>
        {/* Feature B — payment badge. Cash is paid to the
          driver in person, so the amount to hand over is
          shown; e-wallet was already paid from the wallet. */}
        {(booking.paymentMethod ?? booking.payment_method) === "cash" ? (
          <p className="col-span-2">
            <span className="inline-block rounded-full border border-forest/30 bg-mint-soft px-2.5 py-1 text-xs font-medium text-forest dark:border-mint/40 dark:bg-[#1E1E1E] dark:text-mint">
              <Banknote aria-hidden className="mr-1 inline h-3.5 w-3.5" />
              {t("rides.cashPay", { amount: fmtMMK(booking.totalPrice ?? booking.total_price) })}
            </span>
          </p>
        ) : (
          <p>
            <span className="inline-block rounded-full bg-mint-soft px-2.5 py-1 text-xs text-forest/70 dark:bg-[#1E1E1E] dark:text-mint/70">
              <CreditCard aria-hidden className="mr-1 inline h-3.5 w-3.5" />
              {t("rides.walletPaid")}
            </span>
          </p>
        )}
        <p>
          {t("rides.status")}: {booking.status ?? "—"}
        </p>
        <p>
          {t("rides.seats")}: {booking.seats ?? 1}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {cancellable ? (
          <button type="button" className="btn-outline" onClick={onCancel}>
            {t("rides.cancelBooking")}
          </button>
        ) : null}
        {rateable ? (
          <button type="button" className="btn-primary" onClick={onRate}>
            <Star aria-hidden className="mr-1 inline h-4 w-4 fill-current" />
            {t("rides.rateDriver")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

interface OfferCardProps {
  ride: RideLike;
  onComplete: () => void;
  onCancel: () => void;
}

export function OfferCard({ ride, onComplete, onCancel }: OfferCardProps) {
  const { t } = useLanguage();
  const passengers = ridePassengers(ride);
  const active = ride.status === "open" || ride.status === "full";

  return (
    <article className="card">
      <p className="font-medium">
        {rideStart(ride)} → {rideEnd(ride)}
      </p>
      <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
        {fmtTime(rideTime(ride))} · {rideCar(ride)} {ridePlate(ride)} · {t("rides.status")}: {ride.status ?? "—"}
      </p>
      {active ? (
        <p className="mt-1 text-sm">
          {t("rides.tripStatus")}: {tripStatusLabel(rideTripStatus(ride), t)}
        </p>
      ) : null}
      {/* D3: passenger phones — the ?mine=1 response includes
        them only for the ride's own driver, confirmed
        bookings only. */}
      <p className="mt-2 text-sm">
        {t("rides.passengers")}:{" "}
        {passengers.length
          ? passengers.map((p, i) => (
              <span key={p.id ?? i}>
                {i > 0 ? ", " : ""}
                {p.name}
                {p.phone ? (
                  <>
                    {" "}
                    <a href={`tel:${p.phone}`} className="underline">
                      <Phone aria-hidden className="mr-0.5 inline h-3.5 w-3.5" /> {p.phone}
                    </a>
                  </>
                ) : null}
              </span>
            ))
          : t("rides.noneYet")}
      </p>
      {active ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={onComplete}>
            {t("rides.completeRide")}
          </button>
          <button type="button" className="btn-outline" onClick={onCancel}>
            {t("rides.cancelRide")}
          </button>
        </div>
      ) : null}
      {ride.status === "completed" ? (
        <p className="mt-2 text-sm font-medium text-forest dark:text-mint">
          <Check aria-hidden className="mr-1 inline h-4 w-4" />
          {t("rides.completed")}
        </p>
      ) : null}
    </article>
  );
}
