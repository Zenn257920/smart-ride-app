"use client";

import {
  REQUEST_LIST_FALLBACK_MS,
  useAutoRefresh,
} from "@/features/notifications/use-auto-refresh";
import { useState } from "react";
import dynamic from "next/dynamic";
import { TripBanner, YangonCover } from "@/shared/layout/TripLayout";
import Link from "next/link";
import AuthGuard from "@/features/auth/AuthGuard";
import { RefreshCw } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";
import { apiFetch, asArray } from "@/shared/http";
import { fmtMMK } from "@/shared/format";
import {
  rideEnd,
  rideEndLat,
  rideEndLng,
  rideRoute,
  rideStart,
  rideStartLat,
  rideStartLng,
} from "@/features/rides/ride";
import type { RideRequestLike } from "@/features/ride-requests/request";
import type { DashboardData } from "@/features/driver/dashboard";
import { useTripLocation } from "@/features/driver/use-trip-location";
import { useTripActions } from "@/features/driver/use-trip-actions";
import { DriverSummary } from "@/features/driver/DriverSummary";
import { OfferedRides } from "@/features/driver/OfferedRides";

const RideMap = dynamic(() => import("@/features/maps/RideMap"), {
  ssr: false,
  loading: () => <div className="flex h-64 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">…</div>,
});

export default function DriverDashboardPage() {
  return (
    <AuthGuard>
      <DriverDashboardInner />
    </AuthGuard>
  );
}

function DriverDashboardInner() {
  const { t } = useLanguage();
  const [data, setData] = useState<DashboardData | null>(null);
  const [overview, setOverview] = useState(false);
  const [pending, setPending] = useState<RideRequestLike[]>([]);
  const [error, setError] = useState("");
  const [notDriver, setNotDriver] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState<RideRequestLike | null>(null);
  const [acceptMsg, setAcceptMsg] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useAutoRefresh(async () => {
    try {
      const d = await apiFetch<DashboardData>("/api/driver/dashboard");
      setData(d);
      setNotDriver(false);
      // The dashboard response already carries pendingRequests; only fetch
      // ?pending=1 when it is absent.
      if (Array.isArray(d.pendingRequests)) {
        setPending(d.pendingRequests);
      } else {
        try {
          const reqs = await apiFetch<unknown>("/api/ride-requests?pending=1");
          setPending(asArray<RideRequestLike>(reqs).filter((r) => r.status === "open" || r.status === "pending" || !r.status));
        } catch {
          /* pending list is optional */
        }
      }
      setError("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (/404|409|driver/i.test(msg)) setNotDriver(true);
      setError(msg || t("driver.loadFail"));
    } finally {
      setLoading(false);
    }
  }, REQUEST_LIST_FALLBACK_MS);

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

  const rides = data?.rides ?? data?.offeredRides ?? [];
  const driver = data?.driver ?? {};
  const activeRides = rides.filter((r) => r.status === "open" || r.status === "full").length;
  const actions = useTripActions(load);
  useTripLocation(rides);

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
              <DriverSummary data={data} rides={rides} activeRides={activeRides} />
              <OfferedRides rides={rides} actions={actions} />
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
