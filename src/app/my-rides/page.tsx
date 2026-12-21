"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { YangonCover } from "@/components/TripLayout";
import Link from "next/link";
import { useSession } from "@/lib/auth-client";
import AuthGuard from "@/components/AuthGuard";
import { Banknote, Check, CreditCard, Phone, Star } from "lucide-react";
import {
  apiFetch,
  asArray,
  fmtMMK,
  fmtTime,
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
} from "@/lib/api";
import { useLanguage } from "@/lib/i18n";

const RideMap = dynamic(() => import("@/components/RideMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">Loading map…</div>
  ),
});

type Tab = "upcoming" | "past";

interface LiveTrip {
  rideId: string;
  status: string;
  tripStatus: string;
  isLive: boolean;
  driverName?: string;
  driverLat?: number | null;
  driverLng?: number | null;
  driverLocationAt?: string | null;
  locationFresh?: boolean;
  startLabel?: string;
  startLat?: number;
  startLng?: number;
  endLabel?: string;
  endLat?: number;
  endLng?: number;
  routeCoordinates?: Array<[number, number]> | null;
}

/**
 * D4 — passenger live view for one ride. Polls GET /api/rides/:id/live
 * every 10s while the trip is under way and shows the driver marker on
 * the map (autoFit off so the moving marker does not yank the view).
 * Only rendered for confirmed bookings whose trip has started/arrived.
 */
function LiveTripView({ rideId }: { rideId: string }) {
  const { t } = useLanguage();
  const [live, setLive] = useState<LiveTrip | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const d = await apiFetch<LiveTrip>(`/api/rides/${rideId}/live`);
        if (!cancelled) {
          setLive(d);
          setError("");
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : t("rides.liveUnavailable"));
      }
    }
    void load();
    const iv = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideId]);

  if (error && !live) return <p className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>;
  if (!live) return <p className="mt-3 text-sm text-forest/60 dark:text-mint/60">{t("rides.liveLoading")}</p>;

  const markers = [
    ...(live.startLat != null && live.startLng != null
      ? [{ lat: live.startLat, lng: live.startLng, label: live.startLabel ?? "Start", color: "green" as const }]
      : []),
    ...(live.endLat != null && live.endLng != null
      ? [{ lat: live.endLat, lng: live.endLng, label: live.endLabel ?? "End", color: "dark" as const }]
      : []),
    ...(live.driverLat != null && live.driverLng != null
      ? [{ lat: live.driverLat, lng: live.driverLng, label: `${live.driverName ?? "Driver"} (live)`, color: "mint" as const }]
      : []),
  ];
  const center =
    live.driverLat != null && live.driverLng != null
      ? { lat: live.driverLat, lng: live.driverLng }
      : live.startLat != null && live.startLng != null
        ? { lat: live.startLat, lng: live.startLng }
        : undefined;

  return (
    <div className="mt-3 rounded-[12px] bg-mint-soft p-3 dark:bg-[#1E1E1E]">
      <p className="text-sm font-medium">
        {live.tripStatus === "arrived" ? (
          <>
            <Check aria-hidden className="mr-1 inline h-4 w-4" />
            {t("rides.driverArrived")}
          </>
        ) : live.locationFresh ? (
          t("rides.liveOnWay")
        ) : (
          t("rides.liveStale")
        )}
      </p>
      {live.driverLocationAt ? (
        <p className="mt-1 text-xs text-forest/60 dark:text-mint/60">
          {t("rides.locationUpdated")}: {fmtTime(live.driverLocationAt)}
          {live.locationFresh ? "" : ` ${t("rides.locationStaleNote")}`}
        </p>
      ) : null}
      <div className="mt-3">
        <RideMap center={center} markers={markers} routeCoordinates={live.routeCoordinates ?? undefined} height={240} autoFit={false} />
      </div>
    </div>
  );
}

function tripStatusLabel(status: string, t: (key: string) => string): string {
  if (status === "started") return t("rides.statusStarted");
  if (status === "arrived") return t("rides.statusArrived");
  return t("rides.statusScheduled");
}

export default function MyRidesPage() {
  return (
    <AuthGuard>
      <MyRidesInner />
    </AuthGuard>
  );
}

function MyRidesInner() {
  const { t } = useLanguage();
  const { data: session } = useSession();
  const isDriver = (session?.user as { user_type?: string })?.user_type === "driver";
  const [tab, setTab] = useState<Tab>("upcoming");
  const [bookings, setBookings] = useState<BookingLike[]>([]);
  const [offers, setOffers] = useState<RideLike[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelTarget, setCancelTarget] = useState<BookingLike | null>(null);
  const [ratingTarget, setRatingTarget] = useState<BookingLike | null>(null);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  const [ratingMsg, setRatingMsg] = useState("");
  const [ratingBusy, setRatingBusy] = useState(false);
  const [driverAvg, setDriverAvg] = useState<Record<string, { average: number; count: number }>>({});

  const load = useCallback(async () => {
    try {
      const [ridesRes, bookingsRes] = await Promise.allSettled([
        // B7: the server filters to my own offers (?mine=1) — the page
        // used to download every open ride and filter client-side.
        apiFetch<unknown>("/api/rides?mine=1"),
        apiFetch<unknown>("/api/bookings"),
      ]);
      if (ridesRes.status === "fulfilled") {
        setOffers(asArray<RideLike>(ridesRes.value));
      }
      if (bookingsRes.status === "fulfilled") {
        setBookings(asArray<BookingLike>(bookingsRes.value));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("rides.loadFail"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  async function loadDriverAvg(driverId: string) {
    if (driverAvg[driverId]) return;
    try {
      const d = await apiFetch<{ average?: number; rating?: number; count?: number; total?: number }>(`/api/drivers/${driverId}/rating`);
      const avg = d.average ?? d.rating ?? null;
      const count = d.count ?? d.total ?? 0;
      if (avg != null) setDriverAvg((prev) => ({ ...prev, [driverId]: { average: avg, count } }));
    } catch {
      /* average is optional */
    }
  }

  useEffect(() => {
    for (const b of bookings) {
      const ride = b.ride as RideLike | undefined;
      const did = (ride?.driverId ?? ride?.driver_id ?? (ride?.driver as { id?: string } | undefined)?.id) as string | undefined;
      if (did) void loadDriverAvg(did);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings]);

  async function cancelBooking() {
    if (!cancelTarget) return;
    setError("");
    try {
      const res = await apiFetch<{ note?: string; refunded?: number }>(`/api/bookings/${cancelTarget.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      // Feature B — a cash booking refunds nothing (nothing was ever
      // taken); the server says so in `note`, so show that instead of
      // the generic "refund back to your wallet" line.
      setNotice(res.note ?? t("rides.cancelBookingDone"));
      setCancelTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("rides.cancelBookingFail"));
      setCancelTarget(null);
    }
  }

  async function cancelOffer(ride: RideLike) {
    setError("");
    try {
      await apiFetch(`/api/rides/${ride.id}/cancel`, { method: "POST", body: JSON.stringify({}) });
      setNotice(t("rides.cancelOfferDone"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("rides.cancelOfferFail"));
    }
  }

  // D1: mark an offered ride completed (server allows it only after
  // departure). All confirmed passengers are marked as rode — use the
  // driver dashboard to mark individual no-shows.
  async function completeOffer(ride: RideLike) {
    setError("");
    try {
      await apiFetch(`/api/rides/${ride.id}/complete`, { method: "POST", body: JSON.stringify({ noShowBookingIds: [] }) });
      setNotice(t("rides.completeDone"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("rides.completeFail"));
    }
  }

  async function submitRating() {
    if (!ratingTarget) return;
    setRatingMsg("");
    setRatingBusy(true);
    try {
      await apiFetch("/api/ratings", {
        method: "POST",
        body: JSON.stringify({ bookingId: ratingTarget.id, stars, comment: comment.trim() }),
      });
      setRatingMsg(t("rides.ratingThanks"));
      setRatingTarget(null);
      setComment("");
      setStars(5);
    } catch (err) {
      setRatingMsg(err instanceof Error ? err.message : t("rides.ratingFail"));
    } finally {
      setRatingBusy(false);
    }
  }

  function bookingRide(b: BookingLike): RideLike | null {
    return (b.ride as RideLike | undefined) ?? null;
  }

  const past = tab === "past";
  const visibleBookings = bookings.filter((b) => (b.status !== "confirmed" && b.status !== "pending") === past);
  const visibleOffers = offers.filter((r) => (r.status !== "open" && r.status !== "full") === past);

  return (
    <div className="sr-workspace sr-secondary">
      <YangonCover />
      <section className="sr-panel sr-body sr-trips">
        <h1 className="page-title">{t("rides.title")}</h1>

        {notice ? <p className="mt-4 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{notice}</p> : null}
        {error ? (
          <p role="alert" className="mt-4 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {error}
          </p>
        ) : null}

        <div className="sr-tabs">
          {(["upcoming", "past"] as const).map((tb) => (
            <button key={tb} type="button" onClick={() => setTab(tb)} aria-pressed={tab === tb}>
              {t("plan." + tb)}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="mt-5 text-sm text-forest/60 dark:text-mint/60">{t("rides.loading")}</p>
        ) : !isDriver ? (
          <div className="sr-trip-list">
            {visibleBookings.length === 0 ? (
              <div className="card">
                <p className="text-sm text-forest/70 dark:text-mint/70">{t("rides.noBookings")}</p>
              </div>
            ) : (
              visibleBookings.map((b) => {
                const ride = bookingRide(b);
                const did = (ride?.driverId ?? ride?.driver_id ?? (ride?.driver as { id?: string } | undefined)?.id) as
                  | string
                  | undefined;
                const avg = did ? driverAvg[did] : undefined;
                const cancellable = b.status === "confirmed";
                const rateable = b.status === "confirmed" || b.status === "completed";
                return (
                  <article key={b.id} className="card">
                    <p className="font-medium">{ride ? `${rideStart(ride)} → ${rideEnd(ride)}` : `Booking ${b.id.slice(0, 8)}`}</p>
                    <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                      {ride
                        ? `${rideDriverName(ride)} · ${rideCar(ride)} ${ridePlate(ride)} · ${fmtTime(rideTime(ride))}`
                        : fmtTime(b.departureTime ?? b.departure_time)}
                    </p>
                    {avg ? (
                      <p className="mt-1 text-sm">
                        {t("rides.driverRating")}: <Star aria-hidden className="mr-0.5 inline h-4 w-4 fill-current" />
                        {avg.average.toFixed(1)} {t("rides.ratingsCount", { n: avg.count })}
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
                    {ride && b.status === "confirmed" ? (
                      <p className="mt-1 text-sm">
                        {t("rides.tripStatus")}: {tripStatusLabel(rideTripStatus(ride), t)}
                      </p>
                    ) : null}
                    {/* D4: live tracking while the trip is under way. */}
                    {ride && b.status === "confirmed" && (rideTripStatus(ride) === "started" || rideTripStatus(ride) === "arrived") ? (
                      <LiveTripView rideId={ride.id} />
                    ) : null}
                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <p>
                        {t("rides.fare")}: {fmtMMK(b.fareShare ?? b.fare_share)}
                      </p>
                      <p>
                        {t("rides.appFee")}: {fmtMMK(b.appFee ?? b.app_fee)}
                      </p>
                      <p>
                        {t("rides.total")}: <span className="font-medium">{fmtMMK(b.totalPrice ?? b.total_price)}</span>
                      </p>
                      {/* Feature B — payment badge. Cash is paid to the
                        driver in person, so the amount to hand over is
                        shown; e-wallet was already paid from the wallet. */}
                      {(b.paymentMethod ?? b.payment_method) === "cash" ? (
                        <p className="col-span-2">
                          <span className="inline-block rounded-full border border-forest/30 bg-mint-soft px-2.5 py-1 text-xs font-medium text-forest dark:border-mint/40 dark:bg-[#1E1E1E] dark:text-mint">
                            <Banknote aria-hidden className="mr-1 inline h-3.5 w-3.5" />
                            {t("rides.cashPay", { amount: fmtMMK(b.totalPrice ?? b.total_price) })}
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
                        {t("rides.status")}: {b.status ?? "—"}
                      </p>
                      <p>
                        {t("rides.seats")}: {b.seats ?? 1}
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {cancellable ? (
                        <button type="button" className="btn-outline" onClick={() => setCancelTarget(b)}>
                          {t("rides.cancelBooking")}
                        </button>
                      ) : null}
                      {rateable ? (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => {
                            setRatingTarget(b);
                            setRatingMsg("");
                          }}
                        >
                          <Star aria-hidden className="mr-1 inline h-4 w-4 fill-current" />
                          {t("rides.rateDriver")}
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
          <div className="sr-trip-list">
            {visibleOffers.length === 0 ? (
              <div className="card">
                <p className="text-sm text-forest/70 dark:text-mint/70">{t("rides.noOffers")}</p>
              </div>
            ) : (
              visibleOffers.map((r) => (
                <article key={r.id} className="card">
                  <p className="font-medium">
                    {rideStart(r)} → {rideEnd(r)}
                  </p>
                  <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                    {fmtTime(rideTime(r))} · {rideCar(r)} {ridePlate(r)} · {t("rides.status")}: {r.status ?? "—"}
                  </p>
                  {r.status === "open" || r.status === "full" ? (
                    <p className="mt-1 text-sm">
                      {t("rides.tripStatus")}: {tripStatusLabel(rideTripStatus(r), t)}
                    </p>
                  ) : null}
                  {/* D3: passenger phones — the ?mine=1 response includes
                    them only for the ride's own driver, confirmed
                    bookings only. */}
                  <p className="mt-2 text-sm">
                    {t("rides.passengers")}:{" "}
                    {ridePassengers(r).length
                      ? ridePassengers(r).map((p, i) => (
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
                  {r.status === "open" || r.status === "full" ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" className="btn-primary" onClick={() => completeOffer(r)}>
                        {t("rides.completeRide")}
                      </button>
                      <button type="button" className="btn-outline" onClick={() => cancelOffer(r)}>
                        {t("rides.cancelRide")}
                      </button>
                    </div>
                  ) : null}
                  {r.status === "completed" ? (
                    <p className="mt-2 text-sm font-medium text-forest dark:text-mint">
                      <Check aria-hidden className="mr-1 inline h-4 w-4" />
                      {t("rides.completed")}
                    </p>
                  ) : null}
                </article>
              ))
            )}
          </div>
        )}

        <Link className="btn-primary w-full mt-5" href={isDriver ? "/offer-ride" : "/find-ride"}>
          {t(isDriver ? "offer.title" : "find.title")}
        </Link>
        {!isDriver && (
          <Link className="btn-outline w-full mt-3" href="/ride-requests">
            {t("nav.requests")}
          </Link>
        )}
      </section>

      {cancelTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("rides.cancelTitle")}
        >
          <div className="card w-full max-w-sm">
            <h2 className="text-lg font-medium">{t("rides.cancelTitle")}</h2>
            <p className="mt-2 text-sm text-forest/70 dark:text-mint/70">{t("rides.cancelBody")}</p>
            {(cancelTarget.paymentMethod ?? cancelTarget.payment_method) === "cash" ? (
              <p className="mt-2 text-sm font-medium text-forest dark:text-mint">
                <Banknote aria-hidden className="mr-1 inline h-4 w-4" />
                {t("rides.cancelCashNote")}
              </p>
            ) : null}
            <div className="mt-5 flex gap-3">
              <button type="button" className="btn-outline flex-1 py-3.5" onClick={() => setCancelTarget(null)}>
                {t("rides.keepBooking")}
              </button>
              <button type="button" className="btn-danger flex-1 py-3.5" onClick={cancelBooking}>
                {t("rides.confirmCancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {ratingTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("rides.rateTitle")}
        >
          <div className="card w-full max-w-sm">
            <h2 className="text-lg font-medium">{t("rides.rateTitle")}</h2>
            <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
              {bookingRide(ratingTarget) ? rideDriverName(bookingRide(ratingTarget)!) : "Driver"}
            </p>
            <div className="mt-4 flex gap-1" role="radiogroup" aria-label="Stars">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-label={`${s} star${s === 1 ? "" : "s"}`}
                  aria-pressed={stars === s}
                  onClick={() => setStars(s)}
                  className={`inline-flex items-center justify-center rounded-[8px] px-2 py-1 ${stars >= s ? "text-forest dark:text-mint" : "text-forest/25 dark:text-mint/25"}`}
                >
                  <Star aria-hidden className="h-6 w-6 fill-current" />
                </button>
              ))}
            </div>
            <label htmlFor="ratingComment" className="label mt-4">
              {t("rides.commentLabel")}
            </label>
            <textarea
              id="ratingComment"
              className="input min-h-20"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="How was the ride?"
            />
            {ratingMsg ? <p className="mt-3 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{ratingMsg}</p> : null}
            <div className="mt-5 flex gap-3">
              <button type="button" className="btn-outline flex-1 py-3.5" onClick={() => setRatingTarget(null)}>
                {t("rides.close")}
              </button>
              <button type="button" className="btn-primary flex-1 py-3.5 text-base" disabled={ratingBusy} onClick={submitRating}>
                {ratingBusy ? t("rides.saving") : t("rides.saveRating")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
