"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { TripBanner } from "@/components/TripLayout";
import Link from "next/link";
import { useSession } from "@/lib/auth-client";
import AuthGuard from "@/components/AuthGuard";
import RoleGuard from "@/components/RoleGuard";
import LocationField from "@/components/LocationField";
import PricePreview from "@/components/PricePreview";
import RideCard from "@/components/RideCard";
import { CircleCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import {
  apiFetch,
  asArray,
  fetchRoute,
  fmtMMK,
  fmtTime,
  geocode,
  localInputValue,
  YANGON,
  type GeocodeHit,
  type LatLng,
  type RideLike,
  type RideRequestLike,
} from "@/lib/api";
import { resolveTypedLocation } from "@/lib/geocode-fallback";

const RideMap = dynamic(() => import("@/components/RideMap"), {
  ssr: false,
  loading: () => <div className="flex h-80 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">…</div>,
});

export default function OfferRidePage() {
  const { t } = useLanguage();
  return (
    <AuthGuard>
      <RoleGuard allow={["driver"]} redirectTo="/dashboard" message={t("offer.roleMsg")}>
        <OfferRideInner />
      </RoleGuard>
    </AuthGuard>
  );
}

function OfferRideInner() {
  const { data: session } = useSession();
  const { t } = useLanguage();
  const [driverChecked, setDriverChecked] = useState(false);
  const [isDriver, setIsDriver] = useState(false);
  const [startLabel, setStartLabel] = useState("");
  const [endLabel, setEndLabel] = useState("");
  const [start, setStart] = useState<LatLng | null>(null);
  const [end, setEnd] = useState<LatLng | null>(null);
  const [departureTime, setDepartureTime] = useState(() => localInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [carModel, setCarModel] = useState("");
  const [carPlate, setCarPlate] = useState("");
  const [seats, setSeats] = useState(3);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]> | undefined>(undefined);
  const [myRides, setMyRides] = useState<RideLike[]>([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  // Unified matching: open requests that fit the route/time being
  // offered (GET /api/ride-requests scored variant, driver-only).
  // Fetched debounced once the route + time are complete; Accept uses
  // the existing accept endpoint, which creates the ride + bookings +
  // driver credit + member notifications — nothing is duplicated here.
  const [matchingRequests, setMatchingRequests] = useState<RideRequestLike[]>([]);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptMsg, setAcceptMsg] = useState("");

  useEffect(() => {
    if (!isDriver || !start || !end) {
      setMatchingRequests([]);
      return;
    }
    const dep = new Date(departureTime);
    if (Number.isNaN(dep.getTime()) || dep <= new Date()) {
      setMatchingRequests([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const q = new URLSearchParams({
          startLat: String(start.lat),
          startLng: String(start.lng),
          endLat: String(end.lat),
          endLng: String(end.lng),
          departureTime: dep.toISOString(),
        });
        const data = await apiFetch<unknown>(`/api/ride-requests?${q.toString()}`);
        setMatchingRequests(asArray<RideRequestLike>(data));
      } catch {
        setMatchingRequests([]);
      }
    }, 600);
    return () => clearTimeout(t);
  }, [isDriver, start, end, departureTime]);

  async function acceptMatchingRequest(req: RideRequestLike) {
    setAcceptMsg("");
    setAcceptingId(req.id);
    try {
      await apiFetch(`/api/ride-requests/${req.id}/accept`, { method: "POST", body: JSON.stringify({}) });
      setAcceptMsg(t("offer.accepted", { route: `${req.startLabel ?? req.start_label} → ${req.endLabel ?? req.end_label}` }));
      setMatchingRequests((prev) => prev.filter((r) => r.id !== req.id));
    } catch (e) {
      setAcceptMsg(e instanceof Error ? e.message : t("offer.acceptFail"));
    } finally {
      setAcceptingId(null);
    }
  }

  useEffect(() => {
    apiFetch("/api/driver/dashboard")
      .then((d) => {
        setIsDriver(true);
        const o = d as Record<string, unknown>;
        const driver = (o.driver ?? o) as Record<string, unknown>;
        if (typeof driver.car_model === "string") setCarModel(driver.car_model);
        if (typeof driver.carModel === "string") setCarModel(driver.carModel);
        if (typeof driver.car_plate === "string") setCarPlate(driver.car_plate);
        if (typeof driver.carPlate === "string") setCarPlate(driver.carPlate);
      })
      .catch(() => setIsDriver(false))
      .finally(() => setDriverChecked(true));
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch<unknown>("/api/rides?mine=1");
        let list = asArray<RideLike>(data);
        // If the ?mine=1 filter is not implemented server-side, filter client-side.
        const uid = session?.user?.id;
        if (uid && list.length > 0 && !list.every((r) => (r.driverId ?? r.driver_id) === uid)) {
          const mine = list.filter((r) => (r.driverId ?? r.driver_id) === uid || (r.driver as { id?: string } | undefined)?.id === uid);
          if (mine.length > 0) list = mine;
        }
        setMyRides(list);
      } catch {
        /* list is optional */
      }
    })();
  }, [session?.user?.id, success]);

  useEffect(() => {
    if (!start || !end) {
      setRouteCoords(undefined);
      return;
    }
    let alive = true;
    fetchRoute(start, end).then((r) => {
      if (!alive) return;
      setRouteCoords(r?.coordinates);
    });
    return () => {
      alive = false;
    };
  }, [start, end]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    // Typed-only labels have no coords (LocationField sets them only
    // onSelect) — resolve them with /api/geocode first, same as
    // find-ride's search(). Only when nothing matches do we error,
    // naming the field that failed.
    let s = start;
    let en = end;
    if (!s && startLabel.trim()) {
      const resolved = await resolveTypedLocation(startLabel, s, geocode);
      if (resolved.coords) {
        s = resolved.coords;
        setStart(s);
        if (resolved.label) setStartLabel(resolved.label);
      }
    }
    if (!en && endLabel.trim()) {
      const resolved = await resolveTypedLocation(endLabel, en, geocode);
      if (resolved.coords) {
        en = resolved.coords;
        setEnd(en);
        if (resolved.label) setEndLabel(resolved.label);
      }
    }
    if (!s || !en) {
      const missing = [
        ...(!s ? [`${t("find.from")}${startLabel.trim() ? ` ("${startLabel.trim()}")` : ""}`] : []),
        ...(!en ? [`${t("find.to")}${endLabel.trim() ? ` ("${endLabel.trim()}")` : ""}`] : []),
      ];
      setError(t("find.missing", { missing: missing.join(" / ") }));
      return;
    }
    // A6: departure must be in the future (server enforces this too).
    if (Number.isNaN(new Date(departureTime).getTime()) || new Date(departureTime) <= new Date()) {
      setError(t("offer.future"));
      return;
    }
    setLoading(true);
    try {
      await apiFetch("/api/rides", {
        method: "POST",
        body: JSON.stringify({
          startLabel,
          startLat: s.lat,
          startLng: s.lng,
          endLabel,
          endLat: en.lat,
          endLng: en.lng,
          departureTime: new Date(departureTime).toISOString(),
          carModel,
          carPlate,
          seatsTotal: seats,
          routeCoordinates: routeCoords,
        }),
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("offer.fail"));
    } finally {
      setLoading(false);
    }
  }

  const markers = [
    ...(start ? [{ lat: start.lat, lng: start.lng, label: `Start: ${startLabel}`, color: "green" as const }] : []),
    ...(end ? [{ lat: end.lat, lng: end.lng, label: `End: ${endLabel}`, color: "dark" as const }] : []),
  ];

  return (
    <div className="sr-workspace">
      <RideMap
        center={start ?? YANGON}
        markers={markers}
        routeCoordinates={routeCoords}
        onPick={(lat, lng) => {
          if (!start) {
            setStart({ lat, lng });
            setStartLabel(t("offer.pickedOnMap"));
          } else if (!end) {
            setEnd({ lat, lng });
            setEndLabel(t("offer.pickedOnMap"));
          }
        }}
        planner
      />
      <section className="sr-panel sr-forms">
        <TripBanner title={t("offer.title")} />
        <div className="sr-body">
          {driverChecked && !isDriver ? (
            <div className="card mt-5 border-2 border-forest/20 dark:border-mint/20">
              <h2 className="text-lg font-medium">{t("offer.needDriver")}</h2>
              <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">{t("offer.needDriverSub")}</p>
              <Link href="/driver/register" className="btn-primary mt-4">
                {t("offer.registerDriver")}
              </Link>
            </div>
          ) : null}

          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-3">
              <LocationField
                id="startLocation"
                label={t("find.from")}
                value={startLabel}
                onChange={(v) => {
                  setStartLabel(v);
                  setStart(null);
                }}
                onSelect={(h: GeocodeHit) => {
                  setStartLabel(h.label);
                  setStart({ lat: h.lat, lng: h.lng });
                }}
              />
              <LocationField
                id="endLocation"
                label={t("find.to")}
                value={endLabel}
                onChange={(v) => {
                  setEndLabel(v);
                  setEnd(null);
                }}
                onSelect={(h: GeocodeHit) => {
                  setEndLabel(h.label);
                  setEnd({ lat: h.lat, lng: h.lng });
                }}
              />
              <div>
                <label htmlFor="departureTime" className="label">
                  {t("find.departure")}
                </label>
                <input
                  id="departureTime"
                  className="input"
                  type="datetime-local"
                  min={localInputValue(new Date())}
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="carModel" className="label">
                    {t("offer.carModel")}
                  </label>
                  <input
                    id="carModel"
                    className="input"
                    value={carModel}
                    onChange={(e) => setCarModel(e.target.value)}
                    placeholder={t("offer.carModelPh")}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="carPlate" className="label">
                    {t("offer.carPlate")}
                  </label>
                  <input
                    id="carPlate"
                    className="input"
                    value={carPlate}
                    onChange={(e) => setCarPlate(e.target.value)}
                    placeholder={t("offer.carPlatePh")}
                    required
                  />
                </div>
              </div>
              <div>
                <label htmlFor="seats" className="label">
                  {t("offer.seats")}
                </label>
                <input
                  id="seats"
                  className="input"
                  type="number"
                  min={1}
                  max={4}
                  value={seats}
                  onChange={(e) => setSeats(Math.max(1, Math.min(4, Number(e.target.value) || 1)))}
                  required
                />
              </div>
              {error ? (
                <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
                  {error}
                </p>
              ) : null}
              <button type="submit" disabled={loading || !isDriver} className="btn-primary w-full py-3.5 text-base">
                {loading ? t("offer.offering") : t("offer.offerBtn")}
              </button>
              {!isDriver && driverChecked ? (
                <p className="text-center text-xs text-forest/60 dark:text-mint/60">{t("offer.registerFirst")}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <p className="mt-2 text-xs text-forest/60 dark:text-mint/60">{t("offer.mapHint")}</p>
              <div className="mt-4">
                {/* B4: the preview prices from the straight-line distance the
                server uses — no OSRM road distance is passed in any more. */}
                <PricePreview start={start} end={end} passengerCount={seats} label={t("offer.earnings")} />
              </div>
            </div>
          </form>

          {success ? (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-forest/60 p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Ride offered"
            >
              <div className="card w-full max-w-sm text-center">
                <CircleCheck aria-hidden className="mx-auto h-10 w-10 text-forest dark:text-mint" />
                <h2 className="mt-2 text-lg font-medium">{t("offer.successTitle")}</h2>
                <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">{t("offer.successSub")}</p>
                <button type="button" className="btn-primary mt-5 w-full py-3.5 text-base" onClick={() => setSuccess(false)}>
                  {t("offer.done")}
                </button>
              </div>
            </div>
          ) : null}

          {/* Unified matching: open requests on this route — accept one
          instead of publishing a separate offer for the same trip. */}
          {matchingRequests.length > 0 ? (
            <div className="mt-10">
              <h2 className="text-lg font-medium text-forest dark:text-mint">{t("offer.matching", { n: matchingRequests.length })}</h2>
              <p className="section-sub">{t("offer.matchingSub")}</p>
              {acceptMsg ? <p className="mt-3 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{acceptMsg}</p> : null}
              <div className="mt-4 grid grid-cols-1 gap-4">
                {matchingRequests.map((req) => (
                  <article key={req.id} className="card">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 font-medium">
                        {req.startLabel ?? req.start_label} → {req.endLabel ?? req.end_label}
                      </p>
                      <span className="badge shrink-0">
                        {req.matchScore != null ? `${req.matchScore}%` : (req.matchPercentage ?? "")}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                      {fmtTime(req.departureTime ?? req.departure_time)} · {req.passengerName ?? req.passenger_name ?? "Passenger"} ·{" "}
                      {t("req.riders", { n: (req.passengers ?? []).length || 1 })}
                    </p>
                    <p className="mt-2 text-sm">
                      {t("req.estimated")}: <span className="font-medium">{fmtMMK(req.estimatedPrice ?? req.estimated_price)}</span>
                    </p>
                    <div className="mt-4">
                      <button
                        type="button"
                        className="btn-primary w-full py-3.5 sm:w-auto"
                        disabled={acceptingId === req.id}
                        onClick={() => acceptMatchingRequest(req)}
                      >
                        {acceptingId === req.id ? t("offer.accepting") : t("offer.accept")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
          {acceptMsg && matchingRequests.length === 0 ? (
            <p className="mt-6 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{acceptMsg}</p>
          ) : null}

          <div className="mt-10">
            <h2 className="text-lg font-medium text-forest dark:text-mint">{t("offer.myRides")}</h2>
            {myRides.length === 0 ? (
              <p className="mt-2 text-sm text-forest/60 dark:text-mint/60">{t("offer.noRides")}</p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4">
                {myRides.map((r) => (
                  <RideCard key={r.id} ride={r} showMatch={false} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
