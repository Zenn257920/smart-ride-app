"use client";

import Link from "next/link";
import RideCard from "@/features/rides/RideCard";
import { Check, MapPin, Phone, Play } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";
import { ridePassengers, rideTime, rideTripStatus, type RideLike } from "@/features/rides/ride";
import type { useTripActions } from "./use-trip-actions";

type TripActions = ReturnType<typeof useTripActions>;

export function OfferedRides({ rides, actions }: { rides: RideLike[]; actions: TripActions }) {
  const { t } = useLanguage();
  const { completeMsg, tripMsg } = actions;

  return (
    <div className="mt-10">
      <h2 className="text-lg font-medium text-forest dark:text-mint">{t("driver.offered")}</h2>
      {completeMsg ? (
        <p className="mt-3 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{completeMsg}</p>
      ) : null}
      {tripMsg ? <p className="mt-3 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{tripMsg}</p> : null}
      {rides.length === 0 ? (
        <p className="mt-2 text-sm text-forest/60 dark:text-mint/60">
          {t("driver.noOffered")}{" "}
          <Link href="/offer-ride" className="underline">
            {t("driver.offerOne")}
          </Link>
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4">
          {rides.map((ride) => <OfferedRide key={ride.id} ride={ride} actions={actions} />)}
        </div>
      )}
    </div>
  );
}

function OfferedRide({ ride, actions }: { ride: RideLike; actions: TripActions }) {
  const { t } = useLanguage();
  const { noShowByRide, completingId, tripBusyId, completeRide, toggleNoShow, tripAction } = actions;
  const passengers = ridePassengers(ride);
  const tripStatus = rideTripStatus(ride);
  const departure = rideTime(ride);
  const departed = departure && new Date(departure).getTime() <= Date.now();

  return (
    <div>
      <RideCard ride={ride} showMatch={false} />
      {passengers.length > 0 ? (
        <p className="mt-2 px-1 text-sm text-forest/70 dark:text-mint/70">
          {t("driver.passengersLabel")}{" "}
          {passengers.map((p, i) => (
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
          ))}
        </p>
      ) : null}
      {ride.status === "completed" ? (
        <p className="mt-2 px-1 text-sm font-medium text-forest dark:text-mint">
          <Check aria-hidden className="mr-1 inline h-4 w-4" />
          {t("driver.completed")}
        </p>
      ) : ride.status === "open" || ride.status === "full" ? (
        <div className="mt-3 px-1">
          <p className="text-sm text-forest/70 dark:text-mint/70">
            {t("driver.tripStatus")}{" "}
            {tripStatus === "started"
              ? t("driver.going")
              : tripStatus === "arrived"
                ? t("driver.arrived")
                : t("driver.notStarted")}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {tripStatus === "scheduled" ? (
              <button
                type="button"
                className="btn-primary"
                disabled={tripBusyId === ride.id}
                onClick={() => tripAction(ride, "start")}
              >
                {tripBusyId === ride.id ? (
                  t("driver.starting")
                ) : (
                  <>
                    <Play aria-hidden className="mr-1 inline h-4 w-4 fill-current" />
                    {t("driver.startTrip")}
                  </>
                )}
              </button>
            ) : null}
            {tripStatus === "started" ? (
              <button
                type="button"
                className="btn-primary"
                disabled={tripBusyId === ride.id}
                onClick={() => tripAction(ride, "arrive")}
              >
                {tripBusyId === ride.id ? (
                  t("driver.recording")
                ) : (
                  <>
                    <MapPin aria-hidden className="mr-1 inline h-4 w-4" />
                    {t("driver.arrived")}
                  </>
                )}
              </button>
            ) : null}
          </div>
          {!departed ? (
            <p className="mt-3 text-sm text-forest/60 dark:text-mint/60">
              {t("driver.completeAfter", { time: departure ? new Date(departure).toLocaleString() : "—" })}
            </p>
          ) : (
            <>
              {passengers.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                  {passengers.map((p) =>
                    p.id ? (
                      <label
                        key={p.id}
                        className="flex items-center gap-1.5 text-sm text-forest/80 dark:text-mint/80"
                      >
                        <input
                          type="checkbox"
                          checked={(noShowByRide[ride.id] ?? []).includes(p.id)}
                          onChange={() => toggleNoShow(ride.id, p.id!)}
                        />
                        {t("driver.noShow", { name: p.name ?? "Passenger" })}
                      </label>
                    ) : null,
                  )}
                </div>
              ) : null}
              <button
                type="button"
                className="btn-primary mt-2"
                disabled={completingId === ride.id}
                onClick={() => completeRide(ride)}
              >
                {completingId === ride.id ? t("driver.completing") : t("driver.markCompleted")}
              </button>
              <p className="mt-1 text-xs text-forest/60 dark:text-mint/60">{t("driver.noShowNote")}</p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
