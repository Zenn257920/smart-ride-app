"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { TripBanner, YangonCover } from "@/components/TripLayout";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import RideCard from "@/components/RideCard";
import { Banknote, Check, MapPin, Phone, Play, RefreshCw } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import {
  apiFetch,
  asArray,
  fmtMMK,
  fmtNum,
  rideEnd,
  rideEndLat,
  rideEndLng,
  ridePassengers,
  rideRoute,
  rideStart,
  rideStartLat,
  rideStartLng,
  rideTime,
  rideTripStatus,
  type RideLike,
  type RideRequestLike,
} from "@/lib/api";

const RideMap = dynamic(() => import("@/components/RideMap"), {
  ssr: false,
  loading: () => <div className="flex h-64 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">…</div>,
});

interface DriverInfo {
  licenseNumber?: string;
  license_number?: string;
  nrcNumber?: string;
  nrc_number?: string;
  carModel?: string;
  car_model?: string;
  carPlate?: string;
  car_plate?: string;
  carColor?: string;
  car_color?: string;
  carYear?: number;
  car_year?: number;
  verified?: boolean;
  [key: string]: unknown;
}

interface DashboardData {
  driver?: DriverInfo;
  rides?: RideLike[];
  offeredRides?: RideLike[];
  stats?: Record<string, number>;
  earnings?: { base?: number; bonus?: number; total?: number; rideCount?: number; passengerCount?: number };
  balance?: number;
  // Feature B — cash to collect (server-computed, see
  // /api/driver/dashboard): cash bookings are paid in person, never
  // through the wallet. byRide covers confirmed + completed cash
  // bookings only; cancelled / no-show owe nothing.
  cashToCollect?: {
    total?: number;
    byRide?: Array<{ rideId: string; count: number; amount: number }>;
  };
  pendingRequests?: RideRequestLike[];
  [key: string]: unknown;
}

export default function DriverDashboardPage() {
  return (
    <AuthGuard>
      <DriverDashboardInner />
    </AuthGuard>
  );
}

function DriverDashboardInner() {
  const { t } = useLanguage();
  // t changes identity each render; keep a ref so the load callback
  // stays stable (its effect sets a 5s refresh interval).
  const tRef = useRef(t);
  tRef.current = t;
  const [data, setData] = useState<DashboardData | null>(null);
  const [overview, setOverview] = useState(false);
  const [pending, setPending] = useState<RideRequestLike[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notDriver, setNotDriver] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState<RideRequestLike | null>(null);
  const [acceptMsg, setAcceptMsg] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  // D1: no-show booking ids picked per ride (booking id -> checked).
  const [noShowByRide, setNoShowByRide] = useState<Record<string, string[]>>({});
  const [completeMsg, setCompleteMsg] = useState("");
  const [completingId, setCompletingId] = useState<string | null>(null);
  // D4: trip state actions (start / arrive) + location posting.
  const [tripMsg, setTripMsg] = useState("");
  const [tripBusyId, setTripBusyId] = useState<string | null>(null);
  const locatingRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const d = await apiFetch<DashboardData>("/api/driver/dashboard");
      setData(d);
      setNotDriver(false);
      // The dashboard response already carries pendingRequests; only fetch
      // ?pending=1 when it is absent.
      if (Array.isArray((d as { pendingRequests?: unknown }).pendingRequests)) {
        setPending(asArray<RideRequestLike>((d as { pendingRequests?: unknown }).pendingRequests));
      } else {
        try {
          const reqs = await apiFetch<unknown>("/api/ride-requests?pending=1");
          setPending(asArray<RideRequestLike>(reqs).filter((r) => r.status === "open" || r.status === "pending" || !r.status));
        } catch {
          /* pending list is optional */
        }
      }
      const bal = (d as { balance?: number; walletBalance?: number }).balance ?? (d as { walletBalance?: number }).walletBalance;
      if (typeof bal === "number") setBalance(bal);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (/404|409|driver/i.test(msg)) setNotDriver(true);
      setError(msg || tRef.current("driver.loadFail"));
    }
    try {
      const b = await apiFetch<{ balance?: number }>("/api/wallet/balance");
      setBalance(typeof b.balance === "number" ? b.balance : null);
    } catch {
      /* keep dashboard balance */
    }
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function acceptRequest(req: RideRequestLike) {
    setAcceptMsg("");
    try {
      await apiFetch(`/api/ride-requests/${req.id}/accept`, { method: "POST", body: JSON.stringify({}) });
      setAccepting(null);
      setAcceptMsg(t("driver.accepted"));
      await load();
    } catch (e) {
      setAcceptMsg(e instanceof Error ? e.message : t("driver.acceptFail"));
    }
  }

  async function skipRequest(req: RideRequestLike) {
    setAcceptMsg("");
    try {
      await apiFetch(`/api/ride-requests/${req.id}/reject`, { method: "POST", body: JSON.stringify({}) });
      await load();
    } catch (e) {
      setAcceptMsg(e instanceof Error ? e.message : t("driver.skipFail"));
    }
  }

  // D1: mark a ride completed (only after its departure time — the
  // server enforces this too). Checked passengers are marked no-show:
  // they are not refunded and the driver keeps their fareShare, which
  // was already credited at booking/accept time. Completion itself
  // moves no money.
  async function completeRide(ride: RideLike) {
    setCompleteMsg("");
    setCompletingId(ride.id);
    try {
      const res = await apiFetch<{ noShow?: string[] }>(`/api/rides/${ride.id}/complete`, {
        method: "POST",
        body: JSON.stringify({ noShowBookingIds: noShowByRide[ride.id] ?? [] }),
      });
      const noShowCount = res.noShow?.length ?? 0;
      setCompleteMsg(noShowCount > 0 ? t("driver.completeNoShow", { n: noShowCount }) : t("driver.completeAll"));
      setNoShowByRide((prev) => {
        const next = { ...prev };
        delete next[ride.id];
        return next;
      });
      await load();
    } catch (e) {
      setCompleteMsg(e instanceof Error ? e.message : t("driver.completeFail"));
    } finally {
      setCompletingId(null);
    }
  }

  function toggleNoShow(rideId: string, bookingId: string) {
    setNoShowByRide((prev) => {
      const list = prev[rideId] ?? [];
      return {
        ...prev,
        [rideId]: list.includes(bookingId) ? list.filter((id) => id !== bookingId) : [...list, bookingId],
      };
    });
  }

  // D4: move the trip through its states. The server guards the
  // transition (scheduled -> started -> arrived) and notifies the
  // passengers; the button is only a request — the error message
  // (e.g. "can only start within 2 hours of departure") comes back
  // from the server when the gate refuses.
  async function tripAction(ride: RideLike, action: "start" | "arrive") {
    setTripMsg("");
    setTripBusyId(ride.id);
    try {
      await apiFetch(`/api/rides/${ride.id}/trip`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setTripMsg(action === "start" ? t("driver.tripStarted") : t("driver.arrivalRecorded"));
      await load();
    } catch (e) {
      setTripMsg(e instanceof Error ? e.message : t("driver.tripFail"));
    } finally {
      setTripBusyId(null);
    }
  }

  const rides = data?.rides ?? data?.offeredRides ?? [];

  // D4: while any offered trip is 'started', post this phone's
  // geolocation to the server every ~10s so passengers can follow the
  // trip live. Only runs while the dashboard is open; a failed post
  // (e.g. location permission denied) is silent — the trip still works,
  // passengers just see the last known position marked stale.
  const startedRideIds = rides
    .filter((r) => (r.status === "open" || r.status === "full") && rideTripStatus(r) === "started")
    .map((r) => r.id);
  useEffect(() => {
    if (startedRideIds.length === 0) return;
    if (!navigator.geolocation) return;
    const post = () => {
      if (locatingRef.current) return;
      locatingRef.current = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          locatingRef.current = false;
          for (const rideId of startedRideIds) {
            void apiFetch(`/api/rides/${rideId}/location`, {
              method: "POST",
              body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            }).catch(() => undefined);
          }
        },
        () => {
          locatingRef.current = false;
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 },
      );
    };
    post();
    const t = setInterval(post, 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedRideIds.join(",")]);

  const stats = data?.stats ?? {};
  const earnings = data?.earnings ?? {};
  const driver = data?.driver ?? {};
  const activeRides = rides.filter((r) => r.status === "open" || r.status === "full").length;
  const availableSeats = rides.reduce((s, r) => s + ((r.seatsAvailable ?? r.seats_available ?? 0) as number), 0);
  const totalPassengers = rides.reduce((s, r) => s + ridePassengers(r).length, 0);
  const totalEarnings =
    (earnings.total as number | undefined) ??
    (stats.totalEarnings as number | undefined) ??
    (stats.total_earnings as number | undefined) ??
    0;

  if (loading) {
    return (
      <div className="page-wrap">
        <p className="text-sm text-forest/60 dark:text-mint/60">{t("driver.loading")}</p>
      </div>
    );
  }

  if (notDriver) {
    return (
      <div className="page-wrap max-w-xl">
        <div className="card text-center">
          <h1 className="page-title">{t("driver.notDriver")}</h1>
          <p className="section-sub mt-2">{t("driver.notDriverSub")}</p>
          <Link href="/driver/register" className="btn-primary mt-5">
            {t("driver.register")}
          </Link>
        </div>
      </div>
    );
  }

  const firstRide = rides[0];
  const mapMarkers =
    firstRide && rideStartLat(firstRide) != null
      ? [
          { lat: rideStartLat(firstRide)!, lng: rideStartLng(firstRide)!, label: rideStart(firstRide), color: "green" as const },
          ...(rideEndLat(firstRide) != null
            ? [{ lat: rideEndLat(firstRide)!, lng: rideEndLng(firstRide)!, label: rideEnd(firstRide), color: "dark" as const }]
            : []),
        ]
      : [];

  return (
    <div className="sr-workspace">
      {firstRide ? <RideMap planner markers={mapMarkers} routeCoordinates={rideRoute(firstRide)} /> : <YangonCover />}
      <section className="sr-panel sr-forms">
        <TripBanner title={t("reg.driver")} />
        <div className="sr-body">
          <div>
            <p className="section-sub">
              {driver.carModel ?? driver.car_model ?? t("driver.yourCar")}
              {(driver.carPlate ?? driver.car_plate) ? ` · ${driver.carPlate ?? driver.car_plate}` : ""}
              {(driver.carColor ?? driver.car_color) ? ` · ${driver.carColor ?? driver.car_color}` : ""}
              {(driver.carYear ?? driver.car_year) ? ` · ${driver.carYear ?? driver.car_year}` : ""}
              {driver.verified === false ? ` · ${t("driver.notVerified")}` : ""}
            </p>
          </div>
          <div className="flex gap-2 mt-4">
            <Link className="btn-primary flex-1" href="/offer-ride">
              {t("offer.title")}
            </Link>
            <button type="button" onClick={refresh} disabled={refreshing} className="btn-outline">
              {refreshing ? (
                t("driver.refreshing")
              ) : (
                <>
                  <RefreshCw aria-hidden className="mr-1 inline h-4 w-4" />
                  {t("driver.refresh")}
                </>
              )}
            </button>
          </div>
          {error && !data ? (
            <p role="alert" className="mt-4 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
              {error}
            </p>
          ) : null}

          <div className="sr-tabs">
            <button type="button" aria-pressed={!overview} onClick={() => setOverview(false)}>
              {t("bottom.request")} ({pending.length})
            </button>
            <button type="button" aria-pressed={overview} onClick={() => setOverview(true)}>
              {t("nav.dashboard")} ({activeRides})
            </button>
          </div>
          {!overview ? (
            <div className="mt-5">
              <h2 className="text-lg font-medium text-forest dark:text-mint">{t("driver.pending", { n: pending.length })}</h2>
              <p className="section-sub">{t("driver.pendingSub")}</p>
              {acceptMsg ? <p className="mt-3 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{acceptMsg}</p> : null}
              {pending.length === 0 ? (
                <p className="mt-2 text-sm text-forest/60 dark:text-mint/60">{t("driver.noPending")}</p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4">
                  {pending.map((req) => (
                    <div key={req.id} className="card">
                      <p className="font-medium">
                        {req.startLabel ?? req.start_label} → {req.endLabel ?? req.end_label}
                      </p>
                      <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                        {req.passengerName ?? req.passenger_name ?? "Passenger"} · {t("req.estimated")}{" "}
                        {fmtMMK(req.estimatedPrice ?? req.estimated_price)}
                      </p>
                      {/* Unified matching: why this request is on top — the
                    driver's own offered ride it fits best. */}
                      {req.matchScore != null && req.matchedRide ? (
                        <p className="mt-2 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">
                          {t("driver.matchNote", {
                            route: `${req.matchedRide.startLabel} → ${req.matchedRide.endLabel}`,
                            n: req.matchScore,
                          })}
                        </p>
                      ) : null}
                      <div className="mt-3 flex gap-2">
                        <button type="button" className="btn-primary flex-1 py-3.5" onClick={() => setAccepting(req)}>
                          {t("offer.accept")}
                        </button>
                        <button type="button" className="btn-outline flex-1 py-3.5" onClick={() => skipRequest(req)}>
                          {t("common.skip")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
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

              {/* Feature B — cash to collect. Cash bookings never touch the
          wallet, so this is the only place the driver sees what
          passengers still owe in person: confirmed + completed cash
          bookings (cancelled / no-show owe nothing). Per-ride rows
          join the route label from the offered rides below. */}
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
                      <dd>{fmtMMK((earnings.base as number | undefined) ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{t("driver.bonus")}</dt>
                      <dd>{fmtMMK((earnings.bonus as number | undefined) ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-forest/10 pt-1.5 font-medium dark:border-mint/10">
                      <dt>{t("driver.estimatedTotal")}</dt>
                      <dd>{fmtMMK(totalEarnings)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{t("driver.rides")}</dt>
                      <dd>{fmtNum((earnings.rideCount as number | undefined) ?? rides.length)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{t("driver.passengers")}</dt>
                      <dd>{fmtNum((earnings.passengerCount as number | undefined) ?? totalPassengers)}</dd>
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
                    {rides.map((r) => (
                      <div key={r.id}>
                        <RideCard ride={r} showMatch={false} />
                        {/* D3: passenger phones — the dashboard response includes
                    them only for this ride's driver, confirmed bookings
                    only. */}
                        {ridePassengers(r).length > 0 ? (
                          <p className="mt-2 px-1 text-sm text-forest/70 dark:text-mint/70">
                            {t("driver.passengersLabel")}{" "}
                            {ridePassengers(r).map((p, i) => (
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
                        {r.status === "completed" ? (
                          <p className="mt-2 px-1 text-sm font-medium text-forest dark:text-mint">
                            <Check aria-hidden className="mr-1 inline h-4 w-4" />
                            {t("driver.completed")}
                          </p>
                        ) : r.status === "open" || r.status === "full" ? (
                          <div className="mt-3 px-1">
                            {/* D4: trip states. Start becomes available within 2
                        hours of departure (server enforces it); while the
                        trip is started this page posts the phone's
                        location every ~10s for the passenger live view. */}
                            <p className="text-sm text-forest/70 dark:text-mint/70">
                              {t("driver.tripStatus")}{" "}
                              {rideTripStatus(r) === "started"
                                ? t("driver.going")
                                : rideTripStatus(r) === "arrived"
                                  ? t("driver.arrived")
                                  : t("driver.notStarted")}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {rideTripStatus(r) === "scheduled" ? (
                                <button
                                  type="button"
                                  className="btn-primary"
                                  disabled={tripBusyId === r.id}
                                  onClick={() => tripAction(r, "start")}
                                >
                                  {tripBusyId === r.id ? (
                                    t("driver.starting")
                                  ) : (
                                    <>
                                      <Play aria-hidden className="mr-1 inline h-4 w-4 fill-current" />
                                      {t("driver.startTrip")}
                                    </>
                                  )}
                                </button>
                              ) : null}
                              {rideTripStatus(r) === "started" ? (
                                <button
                                  type="button"
                                  className="btn-primary"
                                  disabled={tripBusyId === r.id}
                                  onClick={() => tripAction(r, "arrive")}
                                >
                                  {tripBusyId === r.id ? (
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
                            {(() => {
                              const tm = rideTime(r);
                              const departed = tm ? new Date(tm).getTime() <= Date.now() : false;
                              if (!departed) {
                                return (
                                  <p className="mt-3 text-sm text-forest/60 dark:text-mint/60">
                                    {t("driver.completeAfter", { time: tm ? new Date(tm).toLocaleString() : "—" })}
                                  </p>
                                );
                              }
                              return (
                                <>
                                  {ridePassengers(r).length > 0 ? (
                                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                                      {ridePassengers(r).map((p) =>
                                        p.id ? (
                                          <label
                                            key={p.id}
                                            className="flex items-center gap-1.5 text-sm text-forest/80 dark:text-mint/80"
                                          >
                                            <input
                                              type="checkbox"
                                              checked={(noShowByRide[r.id] ?? []).includes(p.id)}
                                              onChange={() => toggleNoShow(r.id, p.id!)}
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
                                    disabled={completingId === r.id}
                                    onClick={() => completeRide(r)}
                                  >
                                    {completingId === r.id ? t("driver.completing") : t("driver.markCompleted")}
                                  </button>
                                  <p className="mt-1 text-xs text-forest/60 dark:text-mint/60">{t("driver.noShowNote")}</p>
                                </>
                              );
                            })()}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
      {accepting ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-forest/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Accept ride request"
        >
          <div className="card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-b-none p-6 sm:rounded-b-[20px]">
            <h2 className="text-lg font-medium">{t("driver.acceptTitle")}</h2>
            <p className="mt-2 text-sm">
              {accepting.startLabel ?? accepting.start_label} → {accepting.endLabel ?? accepting.end_label}
            </p>
            <table className="mt-4 w-full text-sm">
              <tbody>
                <tr className="border-b border-forest/10 dark:border-mint/10">
                  <td className="py-2">{t("driver.passengerFare")}</td>
                  <td className="py-2 text-right">{fmtMMK(accepting.estimatedPrice ?? accepting.estimated_price)}</td>
                </tr>
                <tr className="border-b border-forest/10 dark:border-mint/10">
                  <td className="py-2">{t("driver.appFee")}</td>
                  <td className="py-2 text-right">
                    {fmtMMK(Math.floor((accepting.estimatedPrice ?? accepting.estimated_price ?? 0) * 0.05))}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-medium">{t("driver.yourEarnings")}</td>
                  <td className="py-2 text-right font-medium">
                    {fmtMMK(Math.floor((accepting.estimatedPrice ?? accepting.estimated_price ?? 0) * 0.95))}
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="mt-5 flex gap-3">
              <button type="button" className="btn-outline flex-1 py-3.5" onClick={() => setAccepting(null)}>
                {t("common.cancel")}
              </button>
              <button type="button" className="btn-primary flex-1 py-3.5" onClick={() => acceptRequest(accepting)}>
                {t("driver.confirmAccept")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
