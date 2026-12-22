"use client";

import { fmtMMK, fmtTime } from "@/shared/format";
import {
  rideAppFee,
  rideCar,
  rideDistance,
  rideDriverName,
  rideEnd,
  rideFareShare,
  rideMatch,
  ridePassengers,
  ridePlate,
  rideSeatsAvailable,
  rideSeatsTotal,
  rideStart,
  rideTime,
  rideTotal,
  type RideLike,
} from "./ride";
import { Phone, CarFront } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";

interface RideCardProps {
  ride: RideLike;
  quantity?: number;
  selected?: boolean;
  onSelect?: (ride: RideLike) => void;
  onBook?: (ride: RideLike) => void;
  showMatch?: boolean;
}

/**
 * Trip-ticket ride card. A taxi ticket leads with the price and the
 * route, not a grid of small labels: big total on the right, the
 * route as a visual timeline on the left, driver + car + plate as one
 * row, and one big Book button. Same data and same APIs as before.
 */
export default function RideCard({ ride, quantity = 1, selected, onSelect, onBook, showMatch = true }: RideCardProps) {
  const { t } = useLanguage();
  const match = rideMatch(ride);
  const total = rideTotal(ride);
  const fare = rideFareShare(ride);
  const fee = rideAppFee(ride);
  const seats = rideSeatsAvailable(ride);
  const seatsTotal = rideSeatsTotal(ride);
  const passengers = ridePassengers(ride);
  const dist = rideDistance(ride);
  const driverName = rideDriverName(ride);

  if (onBook) {
    return (
      <article className="sr-match">
        <button type="button" className="sr-row" aria-expanded={selected} onClick={() => onSelect?.(ride)}>
          <span className="sr-bubble"><CarFront size={23} /></span>
          <span>{rideCar(ride) || driverName}<small>{driverName} · {fmtTime(rideTime(ride))}</small></span>
          <span>{total == null ? "—" : fmtMMK(total * quantity)}<small>{seats != null && t("card.seatsLeft",{n:seats})}</small></span>
        </button>
        {selected && <div className="sr-match-details">
          <p>{rideStart(ride)} → {rideEnd(ride)}</p>
          {showMatch && match != null && <span>{t("card.match",{ n:Math.round(match) })}</span>}
          {ridePlate(ride) && <p>{ridePlate(ride)}</p>}
          {ride.savings != null && Number(ride.savings) > 0 && <p>{t("card.youSave")} · {fmtMMK(Number(ride.savings) * quantity)}</p>}
          <button type="button" className="btn-primary mt-3 w-full" onClick={() => onBook(ride)}>{t("card.book")}</button>
        </div>}
      </article>
    );
  }

  return (
    <article
      onClick={() => onSelect?.(ride)}
      className={`card cursor-pointer transition-shadow hover:shadow-[0_4px_24px_rgba(30,73,39,0.16)] ${
        selected ? "ring-2 ring-forest dark:ring-mint" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        {/* Route timeline */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2.5">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-forest dark:bg-mint" aria-hidden />
            <p className="min-w-0 truncate text-base font-medium text-forest dark:text-mint">{rideStart(ride)}</p>
          </div>
          <div className="ml-[4px] h-4 border-l-2 border-dashed border-forest/30 dark:border-mint/30" aria-hidden />
          <div className="flex items-start gap-2.5">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-forest bg-white dark:border-mint dark:bg-[#141414]" aria-hidden />
            <p className="min-w-0 truncate text-base font-medium text-forest dark:text-mint">{rideEnd(ride)}</p>
          </div>
          <p className="mt-2 pl-5 text-sm text-forest/70 dark:text-mint/70">
            {fmtTime(rideTime(ride))}
            {dist != null ? ` · ${dist.toFixed(1)} km` : ""}
          </p>
        </div>
        {/* Price — the first thing a rider scans for */}
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-medium uppercase tracking-wide text-forest/50 dark:text-mint/50">{t("card.total")}</p>
          <p className="text-2xl font-medium leading-tight text-forest dark:text-mint">
            {total != null ? fmtMMK(total) : "—"}
          </p>
          {showMatch && match != null ? (
            <span className="badge mt-1">{t("card.match", { n: Math.round(match) })}</span>
          ) : null}
        </div>
      </div>

      {/* Seats */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {seats != null ? (
          <span className="badge">{t("card.seatsLeft", { n: seats })}{seatsTotal != null ? ` / ${seatsTotal}` : ""}</span>
        ) : null}
        {ride.savings != null && Number(ride.savings) > 0 ? (
          <span className="badge">{t("card.youSave")}: {fmtMMK(Number(ride.savings))}</span>
        ) : null}
      </div>

      {/* Driver row */}
      <div className="mt-3 flex items-center gap-3 border-t border-forest/10 pt-3 dark:border-mint/10">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint text-base font-medium text-forest" aria-hidden>
          {(driverName || "?").charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-forest dark:text-mint">{driverName}</p>
          <p className="truncate text-sm text-forest/60 dark:text-mint/60">
            {rideCar(ride) || "—"}{ridePlate(ride) ? ` · ${ridePlate(ride)}` : ""}
          </p>
        </div>
      </div>

      {passengers.length > 0 ? (
        <p className="mt-2 truncate text-sm text-forest/60 dark:text-mint/60">
          <span>{t("card.passengers")}: </span>
          {passengers.map((p, i) => (
            <span key={p.id ?? i}>
              {i > 0 ? ", " : ""}
              {p.name}
              {/* D3: phone is only in the data when the server scoped
                  it to this viewer (the ride's driver, confirmed
                  booking) — search lists never carry it. */}
              {p.phone ? (
                <>
                  {" "}
                  <a href={`tel:${p.phone}`} onClick={(e) => e.stopPropagation()} className="underline">
                    <Phone aria-hidden className="mr-0.5 inline h-3.5 w-3.5" /> {p.phone}
                  </a>
                </>
              ) : null}
            </span>
          ))}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-forest/10 pt-3 dark:border-mint/10">
        <div className="text-sm text-forest/60 dark:text-mint/60">
          {fare != null ? <p>{t("card.fareShare")}: <span className="font-medium text-forest dark:text-mint">{fmtMMK(fare)}</span></p> : null}
          {fee != null ? <p>{t("card.appFee")}: {fmtMMK(fee)}</p> : null}
        </div>

      </div>
    </article>
  );
}
