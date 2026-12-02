"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import RideCard from "@/components/RideCard";
import BookingModal from "@/components/BookingModal";
import RequestReceipt from "@/components/RequestReceipt";
import LocationField from "@/components/LocationField";
import PricePreview from "@/components/PricePreview";
import { buildRequestReceipt, type RequestReceiptData } from "@/lib/receipt";
import { useLanguage } from "@/lib/i18n";
import {
  apiFetch,
  asArray,
  fetchRoute,
  fmtMMK,
  fmtTime,
  geocode,
  localInputValue,
  rideEndLat,
  rideEndLng,
  rideRoute,
  rideStartLat,
  rideStartLng,
  YANGON,
  type GeocodeHit,
  type LatLng,
  type RideLike,
  type RideRequestLike,
} from "@/lib/api";

const RideMap = dynamic(() => import("@/components/RideMap"), { ssr: false, loading: () => <div className="flex h-80 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">…</div> });

/**
 * The booking screen — the home of the app for passengers. Map-first,
 * like a taxi app: the map is on top, the search card overlaps it,
 * results read as trip tickets below. Used by both `/` (logged-in
 * passengers) and `/find-ride`; the route wrappers own the auth and
 * role guards.
 */
export default function BookRide() {
  const router = useRouter();
  const { t } = useLanguage();
  const [startLabel, setStartLabel] = useState("");
  const [endLabel, setEndLabel] = useState("");
  const [start, setStart] = useState<LatLng | null>(null);
  const [end, setEnd] = useState<LatLng | null>(null);
  const [departureTime, setDepartureTime] = useState(() => localInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [picking, setPicking] = useState<"start" | "end">("start");
  const [locating, setLocating] = useState(false);
  const [results, setResults] = useState<RideLike[]>([]);
  // D8c: max-price filter — client-side, applied to the search results
  // (the server already priced every match, so no new query is needed).
  const [maxPrice, setMaxPrice] = useState("");
  const maxPriceNum = maxPrice.trim() === "" ? null : Number(maxPrice);
  const visibleResults = maxPriceNum != null && Number.isFinite(maxPriceNum)
    ? results.filter((r) => {
        const total = r.totalPrice ?? r.total_price ?? r.discountedPrice ?? r.discounted_price ?? r.price;
        return total == null || total <= maxPriceNum;
      })
    : results;
  const [selected, setSelected] = useState<RideLike | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<Array<[number, number]> | undefined>(undefined);
  const [bookingRide, setBookingRide] = useState<RideLike | null>(null);
  // Unified matching: open ride requests on the searched route/time
  // that the passenger can join (from /api/rides/search's
  // requestMatches). Joining uses the searched route coords, e-wallet
  // prepay only — the same join endpoint as the ride-requests page.
  const [requestMatches, setRequestMatches] = useState<RideRequestLike[]>([]);
  const [joiningReqId, setJoiningReqId] = useState<string | null>(null);
  // Join receipt (replaces the old one-line join notice): built from
  // the join response + a fresh wallet balance after the prepayment.
  const [receipt, setReceipt] = useState<RequestReceiptData | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ balance?: number }>("/api/wallet/balance")
      .then((b) => setBalance(typeof b.balance === "number" ? b.balance : (b as { data?: { balance?: number } }).data?.balance ?? null))
      .catch(() => undefined);
  }, []);

  const onPick = useCallback((lat: number, lng: number) => {
    const label = t("find.pickedOnMap");
    if (picking === "start") {
      setStart({ lat, lng });
      setStartLabel(label);
    } else {
      setEnd({ lat, lng });
      setEndLabel(label);
    }
  }, [picking, t]);

  async function useMyLocation() {
    if (!navigator.geolocation) {
      setError(t("find.noGeo"));
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setStart({ lat, lng });
        try {
          const hits = await geocode(`${lat},${lng}`);
          setStartLabel(hits[0]?.label ?? t("find.myLocation"));
        } catch {
          setStartLabel(t("find.myLocation"));
        }
        setLocating(false);
      },
      () => {
        setError(t("find.geoFail"));
        setLocating(false);
      },
    );
  }

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    setLoading(true);
    let s = start;
    let en = end;
    // If the user typed a place name but never tapped a suggestion, resolve
    // the text to coordinates instead of failing outright.
    if (!s && startLabel.trim()) {
      try {
        const hits = await geocode(startLabel.trim());
        if (hits[0]) {
          s = { lat: hits[0].lat, lng: hits[0].lng };
          setStart(s);
          setStartLabel(hits[0].label);
        }
      } catch {
        // No match — handled by the check below.
      }
    }
    if (!en && endLabel.trim()) {
      try {
        const hits = await geocode(endLabel.trim());
        if (hits[0]) {
          en = { lat: hits[0].lat, lng: hits[0].lng };
          setEnd(en);
          setEndLabel(hits[0].label);
        }
      } catch {
        // No match — handled by the check below.
      }
    }
    if (!s || !en) {
      const missing = [
        ...(!s ? [`${t("find.from")}${startLabel.trim() ? ` ("${startLabel.trim()}")` : ""}`] : []),
        ...(!en ? [`${t("find.to")}${endLabel.trim() ? ` ("${endLabel.trim()}")` : ""}`] : []),
      ];
      setError(t("find.missing", { missing: missing.join(" / ") }));
      setLoading(false);
      return;
    }
    setSearched(true);
    try {
      const q = new URLSearchParams({
        startLat: String(s.lat),
        startLng: String(s.lng),
        endLat: String(en.lat),
        endLng: String(en.lng),
        departureTime: new Date(departureTime).toISOString(),
      });
      const data = await apiFetch<unknown>(`/api/rides/search?${q.toString()}`);
      const o = data as { requestMatches?: unknown };
      // requestMatches is a top-level array on the search response
      // (asArray would pick `matches` first, so read it directly).
      setRequestMatches(
        Array.isArray(o.requestMatches) ? (o.requestMatches as RideRequestLike[]) : [],
      );
      // Search returns { matches: [{ ride, driverName, carModel, carPlate,
      // seatsAvailable, departureTime, matchScore, fareShare,
      // appCommissionPerPassenger, discountedPrice, savings, ... }] } —
      // flatten each match onto its ride row for RideCard.
      const raw = asArray<Record<string, unknown>>(data);
      setResults(
        raw.map((m) => {
          const ride = (m.ride as Record<string, unknown> | undefined) ?? m;
          return {
            ...ride,
            driverName: m.driverName ?? ride.driverName,
            carModel: m.carModel ?? ride.carModel,
            carPlate: m.carPlate ?? ride.carPlate,
            seatsAvailable: m.seatsAvailable ?? ride.seatsAvailable,
            departureTime: m.departureTime ?? ride.departureTime,
            matchScore: m.matchScore,
            matchPercentage: m.matchPercentage,
            fareShare: m.fareShare,
            appFee: m.appCommissionPerPassenger,
            totalPrice: m.discountedPrice,
            savings: m.savings,
            distanceKm: m.passengerDistanceKm ?? ride.distanceKm,
          } as RideLike;
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("find.searchFail"));
      setResults([]);
      setRequestMatches([]);
    } finally {
      setLoading(false);
    }
  }

  async function joinRequestMatch(req: RideRequestLike) {
    // Join with the searched route coords — the join endpoint checks
    // direction / pickup / dropoff distance against the request, so
    // the searched route is the right input (it is what matched).
    if (!start || !end) return;
    setReceipt(null);
    setError("");
    setJoiningReqId(req.id);
    try {
      const data = await apiFetch<unknown>(`/api/ride-requests/${req.id}/join`, {
        method: "POST",
        body: JSON.stringify({
          startLabel,
          startLat: start.lat,
          startLng: start.lng,
          endLabel,
          endLat: end.lat,
          endLng: end.lng,
        }),
      });
      // Fresh balance after the prepayment, so the receipt can show
      // before (after + paid) and after.
      let balanceAfter: number | null = null;
      try {
        const b = await apiFetch<{ balance?: number }>("/api/wallet/balance");
        if (typeof b.balance === "number") {
          balanceAfter = b.balance;
          setBalance(b.balance);
        }
      } catch {
        /* balance optional — receipt falls back to the paid amount only */
      }
      const built =
        balanceAfter != null
          ? buildRequestReceipt("join", data, balanceAfter)
          : null;
      if (built) setReceipt(built);
      setRequestMatches((prev) => prev.filter((r) => r.id !== req.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("find.joinFail"));
    } finally {
      setJoiningReqId(null);
    }
  }

  async function selectRide(ride: RideLike) {
    setSelected(ride);
    const existing = rideRoute(ride);
    if (existing && existing.length > 1) {
      setSelectedRoute(existing);
      return;
    }
    const sLat = rideStartLat(ride);
    const sLng = rideStartLng(ride);
    const eLat = rideEndLat(ride);
    const eLng = rideEndLng(ride);
    if (sLat != null && sLng != null && eLat != null && eLng != null) {
      const r = await fetchRoute({ lat: sLat, lng: sLng }, { lat: eLat, lng: eLng });
      setSelectedRoute(r?.coordinates ?? [[sLat, sLng], [eLat, eLng]]);
    } else {
      setSelectedRoute(undefined);
    }
  }

  const markers = [
    ...(start ? [{ lat: start.lat, lng: start.lng, label: `Start: ${startLabel}`, color: "green" as const }] : []),
    ...(end ? [{ lat: end.lat, lng: end.lng, label: `End: ${endLabel}`, color: "dark" as const }] : []),
    ...(selected && rideStartLat(selected) != null ? [{ lat: rideStartLat(selected)!, lng: rideStartLng(selected)!, label: "Ride start", color: "mint" as const }] : []),
  ];

  return (
    <div className="page-wrap">
      <h1 className="page-title">{t("find.title")}</h1>
      <p className="section-sub">{t("find.sub")}</p>

      {/* Map first — the map is the screen, the search card sits on it */}
      <div className="mt-5 overflow-hidden rounded-[20px]">
        <RideMap center={start ?? YANGON} markers={markers} routeCoordinates={selectedRoute} onPick={onPick} height={340} />
      </div>

      <form onSubmit={search} className="card relative z-10 -mt-12 grid grid-cols-1 gap-4 shadow-[0_8px_32px_rgba(30,73,39,0.20)] md:grid-cols-2">
        <LocationField
          id="startLocation"
          label={t("find.from")}
          value={startLabel}
          onChange={(v) => { setStartLabel(v); setStart(null); }}
          onSelect={(h: GeocodeHit) => { setStartLabel(h.label); setStart({ lat: h.lat, lng: h.lng }); }}
          onUseMyLocation={useMyLocation}
          locating={locating}
        />
        <LocationField
          id="endLocation"
          label={t("find.to")}
          value={endLabel}
          onChange={(v) => { setEndLabel(v); setEnd(null); }}
          onSelect={(h: GeocodeHit) => { setEndLabel(h.label); setEnd({ lat: h.lat, lng: h.lng }); }}
        />
        <p className="text-xs leading-relaxed text-forest/60 dark:text-mint/60 md:col-span-2">
          {t("find.hint")}
        </p>
        <div>
          <label htmlFor="departureTime" className="label">{t("find.departure")}</label>
          <input id="departureTime" className="input" type="datetime-local" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="maxPrice" className="label">{t("find.maxPrice")}</label>
          <input id="maxPrice" className="input" type="number" min={0} step={500} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="e.g. 10000" />
        </div>
        <div className="flex items-end gap-2 md:col-span-2">
          <div className="flex rounded-[12px] border border-forest/20 p-1 dark:border-mint/25">
            {(["start", "end"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPicking(k)}
                aria-pressed={picking === k}
                className={`rounded-[8px] px-3 py-2 text-sm ${picking === k ? "bg-forest text-mint dark:bg-mint dark:text-forest" : "text-forest/70 dark:text-mint/70"}`}
              >
                {k === "start" ? t("find.pickStart") : t("find.pickEnd")}
              </button>
            ))}
          </div>
          <button type="submit" disabled={loading} className="btn-primary flex-1 py-3.5 text-base">{loading ? t("find.searching") : t("find.searchBtn")}</button>
        </div>
      </form>

      {error ? <p role="alert" className="mt-4 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}

      <div className="mt-5">
        <PricePreview start={start} end={end} />
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-lg font-medium text-forest dark:text-mint">
          {searched
            ? (visibleResults.length !== results.length
                ? t("find.resultsFiltered", { n: visibleResults.length, total: results.length })
                : t("find.resultsCount", { n: visibleResults.length }))
            : t("find.resultsHint")}
        </h2>
        {loading ? (
          <p className="text-sm text-forest/60 dark:text-mint/60">{t("find.searchingRides")}</p>
        ) : searched && results.length === 0 ? (
          <div className="card"><p className="text-sm text-forest/70 dark:text-mint/70">{t("find.noResults")}</p></div>
        ) : searched && visibleResults.length === 0 ? (
          <div className="card"><p className="text-sm text-forest/70 dark:text-mint/70">{t("find.noResultsPrice")}</p></div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {visibleResults.map((r) => (
              <RideCard key={r.id} ride={r} selected={selected?.id === r.id} onSelect={selectRide} onBook={setBookingRide} />
            ))}
          </div>
        )}

        {/* Unified matching: open ride requests on the same route —
            join one instead of waiting for a driver to offer. */}
        {searched && !loading && requestMatches.length > 0 ? (
          <div className="mt-8">
            <h2 className="mb-3 text-lg font-medium text-forest dark:text-mint">
              {t("find.similarRequests", { n: requestMatches.length })}
            </h2>
            <p className="mb-3 text-sm text-forest/60 dark:text-mint/60">{t("find.similarRequestsSub")}</p>
            <div className="grid grid-cols-1 gap-4">
              {requestMatches.map((req) => (
                <article key={req.id} className="card">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-medium">{req.startLabel ?? req.start_label} → {req.endLabel ?? req.end_label}</p>
                    <span className="badge shrink-0">{(req.matchScore ?? req.matchPercentage) != null ? t("find.match", { n: req.matchScore ?? req.matchPercentage ?? 0 }) : ""}</span>
                  </div>
                  <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                    {fmtTime(req.departureTime ?? req.departure_time)} · {req.passengerName ?? req.passenger_name ?? "Passenger"} · {t("find.riders", { n: (req.passengers ?? []).length || req.memberCount || 1 })}{req.seatsLeft != null ? ` · ${t("card.seatsLeft", { n: req.seatsLeft })}` : ""}
                  </p>
                  <p className="mt-2 text-sm">{t("find.estimated")}: <span className="font-medium">{fmtMMK(req.estimatedPrice ?? req.estimated_price)}</span></p>
                  <div className="mt-4">
                    <button
                      type="button"
                      className="btn-primary w-full py-3.5 text-base sm:w-auto"
                      disabled={joiningReqId === req.id}
                      onClick={() => joinRequestMatch(req)}
                    >
                      {joiningReqId === req.id ? t("find.joining") : t("find.join")}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {bookingRide ? (
        <BookingModal
          ride={bookingRide}
          balance={balance}
          pickup={start}
          dropoff={end}
          onClose={() => setBookingRide(null)}
          onBooked={() => {
            setBookingRide(null);
            router.push("/my-rides");
          }}
        />
      ) : null}

      {receipt ? (
        <RequestReceipt
          receipt={receipt}
          onViewRequest={() => {
            setReceipt(null);
            router.push("/ride-requests");
          }}
          onClose={() => setReceipt(null)}
        />
      ) : null}
    </div>
  );
}
