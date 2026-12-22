"use client";

import { useEffect, useState } from "react";
import { CarFront, RefreshCw } from "lucide-react";
import { fmtMMK, fmtTime } from "@/shared/format";
import { apiFetch } from "@/shared/http";
import { useLanguage } from "@/shared/i18n/i18n";
import type { RideLike } from "./ride";

type Offer = RideLike & {
  startLabel: string;
  endLabel: string;
  departureTime: string;
  totalPrice: number;
  seatsAvailable: number;
};

export default function DriverOffers({ onBook }: { onBook: (ride: Offer) => void }) {
  const { t } = useLanguage();
  const [rides, setRides] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(3);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<{ rides: Offer[] }>("/api/rides/available", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((data) => {
        if (!controller.signal.aborted) setRides(data.rides);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refresh]);

  function reload() {
    setFailed(false);
    setLoading(true);
    setRefresh((value) => value + 1);
  }

  return (
    <section aria-labelledby="driver-offers-title" aria-busy={loading}>
      <div className="sr-between sr-history">
        <h2 id="driver-offers-title">{t("find.driverOffers")}</h2>
        <button type="button" onClick={reload} disabled={loading} className="shrink-0">
          <RefreshCw size={15} aria-hidden className={loading ? "animate-spin" : ""} />
          {t(failed ? "common.retry" : "req.refresh")}
        </button>
      </div>
      {failed ? (
        <p className="sr-error" role="alert">{t("find.offersError")}</p>
      ) : (
        <>
          <p className="section-sub" role="status">
            {t(loading ? "common.loading" : rides.length ? "find.fullRoute" : "find.noOffers")}
          </p>
          {rides.slice(0, limit).map((ride) => (
            <article key={ride.id} className="sr-match space-y-2 py-4">
              <div className="flex items-center gap-3">
                <span className="sr-bubble shrink-0"><CarFront size={21} aria-hidden /></span>
                <div className="min-w-0">
                  <h3 className="break-words font-semibold">{ride.startLabel} → {ride.endLabel}</h3>
                  <p className="text-sm">{fmtTime(ride.departureTime)}</p>
                </div>
              </div>
              <p className="text-sm">
                {ride.driverName}{ride.carModel && ` · ${ride.carModel}`} · {t("card.seatsLeft", { n: ride.seatsAvailable })}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{t("book.perSeat", { price: fmtMMK(ride.totalPrice) })}</strong>
                <button type="button" className="btn-primary" disabled={loading} onClick={() => onBook(ride)}>
                  {t("card.book")}
                </button>
              </div>
            </article>
          ))}
          {limit < rides.length && (
            <button type="button" className="btn-outline mt-3 w-full" onClick={() => setLimit(limit + 5)}>
              {t("find.moreOffers", { n: rides.length - limit })}
            </button>
          )}
        </>
      )}
    </section>
  );
}
