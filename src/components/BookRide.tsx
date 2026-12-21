"use client";

import { useMemo, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import RideCard from "@/components/RideCard";
import BookingModal from "@/components/BookingModal";
import RequestReceipt from "@/components/RequestReceipt";
import {
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock3,
  History,
  MapPin,
  Search,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { useSession } from "@/lib/auth-client";
import { readTripDraft, saveTripDraft, validPlace } from "@/lib/trip-draft";
import PlacePicker, { placeNamed } from "./PlacePicker";
import { Sheet, TripBanner, YangonCover } from "./TripLayout";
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
  rideSeatsAvailable,
  rideTotal,
  type RouteResult,
  type GeocodeHit,
  type RideLike,
  type RideRequestLike,
} from "@/lib/api";

const RideMap = dynamic(() => import("@/components/RideMap"), {
  ssr: false,
  loading: () => <div className="flex h-80 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">…</div>,
});

type Popup = "start" | "end" | "time" | "seats" | "max";
const popular = [
  ["Myanmar Plaza", "Bahan"],
  ["Junction City", "Pabedan"],
  ["Yangon Central Railway Station", "Mingala Taungnyunt"],
];

export default function BookRide({ guest = false, pending = false }: { guest?: boolean; pending?: boolean }) {
  const router = useRouter();
  const { t, lang } = useLanguage();
  const { data: session } = useSession();
  const historyKey = "sr-places-" + session?.user.id;
  const [start, setStart] = useState(() => placeNamed("Hledan"));
  const [end, setEnd] = useState(() => placeNamed("Sule Pagoda"));
  const [departureTime, setDepartureTime] = useState("");
  const [schedule, setSchedule] = useState("");
  const [seats, setSeats] = useState(1);
  const [picking, setPicking] = useState<"start" | "end" | null>(null);
  const [locating, setLocating] = useState(false);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [exploring, setExploring] = useState(false);
  const [recent, setRecent] = useState<GeocodeHit[]>([]);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [joinTarget, setJoinTarget] = useState<RideRequestLike | null>(null);
  const panel = useRef<HTMLElement>(null);
  const startLabel = start.label;
  const endLabel = end.label;
  const [results, setResults] = useState<RideLike[]>([]);
  const [maxPrice, setMaxPrice] = useState("");
  const visibleResults = results.filter(
    (ride) => (rideSeatsAvailable(ride) ?? 1) >= seats && (!maxPrice || (rideTotal(ride) ?? 0) * seats <= Number(maxPrice)),
  );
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
    if (guest) return;
    let current = true;
    const draft = readTripDraft("login");
    if (draft) {
      setStart(draft.start);
      setEnd(draft.end);
      setDepartureTime(draft.departure);
      setSeats(draft.seats);
    }
    try {
      const stored = JSON.parse(sessionStorage.getItem(historyKey) || "[]");
      setRecent(Array.isArray(stored) ? stored.filter(validPlace) : []);
      sessionStorage.removeItem("sr-login");
    } catch {
      /* Private browsing may disable storage. */
    }
    apiFetch<{ balance?: number; data?: { balance?: number } }>("/api/wallet/balance")
      .then((b) => {
        if (current) setBalance(b.balance ?? b.data?.balance ?? null);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [guest, historyKey]);

  useEffect(() => {
    setRoute(null);
    if (guest) return;
    let current = true;
    fetchRoute(start, end).then((r) => {
      if (current) setRoute(r);
    });
    return () => {
      current = false;
    };
  }, [guest, start, end]);

  useEffect(() => {
    let current = true;
    setSelectedRoute(undefined);
    if (!selected) return;
    const coordinates = rideRoute(selected);
    const a = rideStartLat(selected),
      b = rideStartLng(selected);
    const c = rideEndLat(selected),
      d = rideEndLng(selected);
    if (coordinates && coordinates.length > 1) setSelectedRoute(coordinates);
    else if (a != null && b != null && c != null && d != null) {
      fetchRoute({ lat: a, lng: b }, { lat: c, lng: d }).then((r) => {
        if (current) setSelectedRoute(r?.coordinates);
      });
    }
    return () => {
      current = false;
    };
  }, [selected]);

  const markers = useMemo(
    () => [
      { ...start, color: "green" as const },
      { ...end, color: "dark" as const },
      ...(selected && rideStartLat(selected) != null && rideStartLng(selected) != null
        ? [{ lat: rideStartLat(selected)!, lng: rideStartLng(selected)!, label: t("find.from"), color: "mint" as const }]
        : []),
    ],
    [start, end, selected, t],
  );

  function pick(key: "start" | "end", place: GeocodeHit) {
    setPopup(null);
    setPicking(null);
    setError("");
    setExploring(true);
    if (key === "start") setStart(place);
    else setEnd(place);
  }

  function locate() {
    setPopup(null);
    if (!navigator.geolocation) {
      setError(t("find.noGeo"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude,
          lng = pos.coords.longitude;
        let label = t("find.myLocation");
        if (!guest) {
          try {
            label = (await geocode(lat + "," + lng))[0]?.label || label;
          } catch {
            /* Keep the coordinates. */
          }
        }
        pick("start", { lat, lng, label });
        setLocating(false);
      },
      () => {
        setError(t("find.geoFail"));
        setLocating(false);
      },
      { timeout: 12000 },
    );
  }

  function continueTo(key: "login" | "request") {
    saveTripDraft(key, { start, end, departure: departureTime, seats });
    router.push(key === "login" ? "/login" : "/ride-requests");
  }

  async function search() {
    if (start.lat === end.lat && start.lng === end.lng) return setError(t("plan.same"));
    if (departureTime && new Date(departureTime).getTime() <= Date.now()) return setError(t("offer.future"));
    if (guest) return continueTo("login");
    setLoading(true);
    setError("");
    setPicking(null);
    setSelected(null);
    setMaxPrice("");
    panel.current?.scrollTo(0, 0);
    const updated = [end, ...recent.filter((p) => p.lat !== end.lat || p.lng !== end.lng)].slice(0, 8);
    setRecent(updated);
    try {
      sessionStorage.setItem(historyKey, JSON.stringify(updated));
    } catch {
      /* Optional history. */
    }
    setSearched(true);
    try {
      const q = new URLSearchParams({
        startLat: String(start.lat),
        startLng: String(start.lng),
        endLat: String(end.lat),
        endLng: String(end.lng),
        departureTime: departureTime ? new Date(departureTime).toISOString() : new Date().toISOString(),
      });
      const data = await apiFetch<unknown>(`/api/rides/search?${q.toString()}`);
      const o = data as { requestMatches?: unknown };
      // requestMatches is a top-level array on the search response
      // (asArray would pick `matches` first, so read it directly).
      setRequestMatches(Array.isArray(o.requestMatches) ? (o.requestMatches as RideRequestLike[]) : []);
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
      const built = balanceAfter != null ? buildRequestReceipt("join", data, balanceAfter) : null;
      if (built) setReceipt(built);
      else router.push("/ride-requests");
      setRequestMatches((prev) => prev.filter((r) => r.id !== req.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("find.joinFail"));
    } finally {
      setJoiningReqId(null);
    }
  }

  function editRoute() {
    setSearched(false);
    setError("");
    setSelected(null);
    panel.current?.scrollTo(0, 0);
  }

  const close = () => setPopup(null);
  const welcome = guest && !exploring;
  const destinations = recent.length ? recent : popular.map(([name]) => placeNamed(name, lang));
  return (
    <div className="sr-workspace">
      {welcome ? (
        <YangonCover onExplore={() => setExploring(true)} />
      ) : (
        <RideMap
          planner
          center={start}
          markers={markers}
          routeCoordinates={selectedRoute ?? route?.coordinates}
          routeLabel={!selectedRoute && route ? route.durationMin + " min · " + route.distanceKm.toFixed(1) + " km" : undefined}
          onPick={picking ? (lat, lng) => pick(picking, { lat, lng, label: t("find.pickedOnMap") }) : undefined}
        />
      )}
      {picking && (
        <button type="button" className="sr-picking" onClick={() => setPicking(null)}>
          {t(picking === "start" ? "find.pickStart" : "find.pickEnd")} · {t("common.cancel")}
        </button>
      )}
      <section className="sr-panel" ref={panel} aria-label={t("find.title")}>
        {!searched ? (
          <>
            <TripBanner title={t("find.title")} />
            <div className="sr-body sr-planner">
              <div className="sr-fields">
                <button disabled={locating} onClick={() => setPopup("start")}>
                  <i />
                  <span>
                    <small>{t("find.from")}</small>
                    {locating ? "…" : startLabel}
                  </span>
                </button>
                <button onClick={() => setPopup("end")}>
                  <i />
                  <span>
                    <small>{t("find.to")}</small>
                    {endLabel}
                  </span>
                </button>
                <button
                  disabled={locating}
                  className="sr-swap"
                  aria-label={t("plan.swap")}
                  onClick={() => {
                    setStart(end);
                    setEnd(start);
                    setExploring(true);
                    setError("");
                  }}
                >
                  <ArrowUpDown size={20} />
                </button>
              </div>
              <div className="sr-options">
                <button
                  onClick={() => {
                    setSchedule(departureTime || localInputValue(new Date(Date.now() + 3600000)));
                    setPopup("time");
                  }}
                >
                  <Clock3 size={19} />
                  <span>{departureTime ? fmtTime(departureTime) : t("plan.now")}</span>
                  <ChevronDown size={16} />
                </button>
                <button onClick={() => setPopup("seats")}>
                  <UserRound size={19} />
                  {t(seats === 1 ? "plan.seat" : "plan.seats", { n: seats })}
                  <ChevronDown size={16} />
                </button>
              </div>
              <button type="button" className="btn-primary sr-search" disabled={loading || locating || pending} onClick={search}>
                <Search size={20} />
                {t("find.searchBtn")}
              </button>
              {error && (
                <p className="sr-error" role="alert">
                  {error}
                </p>
              )}
              <div className="sr-between sr-history">
                <h2>{t(recent.length ? "plan.recent" : "plan.popular")}</h2>
                <button onClick={() => setPopup("end")}>{t("plan.all")}</button>
              </div>
              {destinations.slice(0, 3).map((place, i) => (
                <button className="sr-row" key={place.lat + "," + place.lng} onClick={() => pick("end", place)}>
                  <span className="sr-bubble">{recent.length ? <History size={20} /> : <MapPin size={20} />}</span>
                  <span>
                    {place.label}
                    <small>{recent.length ? t("plan.city") : popular[i][1]}</small>
                  </span>
                  <ArrowUpRight size={18} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="sr-body sr-results">
            <div className="sr-between">
              <button onClick={editRoute} disabled={loading || !!joiningReqId} aria-label={t("common.back")}>
                <ArrowLeft />
              </button>
              <h1>{t("plan.route")}</h1>
            </div>
            <div className="sr-summary">
              <p>{startLabel}</p>
              <p>{endLabel}</p>
            </div>
            {error && (
              <p className="sr-error" role="alert">
                {error}
              </p>
            )}
            <div className="sr-between sr-history">
              <h2>{t("find.resultsCount", { n: visibleResults.length })}</h2>
              <button onClick={() => setPopup("max")}>
                <SlidersHorizontal size={16} />
                {maxPrice ? fmtMMK(+maxPrice) : t("plan.max")}
              </button>
            </div>
            {loading ? (
              <p role="status">{t("find.searchingRides")}</p>
            ) : (
              <>
                {!visibleResults.length && <p className="section-sub">{t(maxPrice ? "find.noResultsPrice" : "find.noResults")}</p>}
                {visibleResults.map((ride) => (
                  <RideCard
                    key={ride.id}
                    ride={ride}
                    quantity={seats}
                    selected={selected?.id === ride.id}
                    onSelect={setSelected}
                    onBook={setBookingRide}
                  />
                ))}
                {seats === 1 && (
                  <button className="btn-outline mt-4 w-full" onClick={() => continueTo("request")}>
                    {t("plan.request")}
                  </button>
                )}
                {seats === 1 && (
                  <details className="mt-4 text-sm">
                    <summary>{t("plan.match")}</summary>
                    <PricePreview start={start} end={end} />
                  </details>
                )}
                {seats === 1 && !loading && requestMatches.length > 0 ? (
                  <div className="mt-8">
                    <h2 className="mb-3 text-lg font-medium text-forest dark:text-mint">
                      {t("find.similarRequests", { n: requestMatches.length })}
                    </h2>
                    <p className="mb-3 text-sm text-forest/60 dark:text-mint/60">{t("find.similarRequestsSub")}</p>
                    <div className="grid grid-cols-1 gap-4">
                      {requestMatches.map((req) => (
                        <article key={req.id} className="card">
                          <div className="flex items-start justify-between gap-3">
                            <p className="min-w-0 font-medium">
                              {req.startLabel ?? req.start_label} → {req.endLabel ?? req.end_label}
                            </p>
                            <span className="badge shrink-0">
                              {(req.matchScore ?? req.matchPercentage) != null
                                ? t("find.match", { n: req.matchScore ?? req.matchPercentage ?? 0 })
                                : ""}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                            {fmtTime(req.departureTime ?? req.departure_time)} · {req.passengerName ?? req.passenger_name ?? "Passenger"}{" "}
                            · {t("find.riders", { n: (req.passengers ?? []).length || req.memberCount || 1 })}
                            {req.seatsLeft != null ? ` · ${t("card.seatsLeft", { n: req.seatsLeft })}` : ""}
                          </p>
                          <p className="mt-2 text-sm">
                            {t("find.estimated")}:{" "}
                            <span className="font-medium">{fmtMMK(req.estimatedPrice ?? req.estimated_price)}</span>
                          </p>
                          <div className="mt-4">
                            <button
                              type="button"
                              className="btn-primary w-full py-3.5 text-base sm:w-auto"
                              disabled={!!joiningReqId}
                              onClick={() => setJoinTarget(req)}
                            >
                              {joiningReqId === req.id ? t("find.joining") : t("find.join")}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}
      </section>
      {(popup === "start" || popup === "end") && (
        <PlacePicker
          guest={guest}
          pickup={popup === "start"}
          close={close}
          locate={locate}
          onSelect={(place) => pick(popup, place)}
          onMap={() => {
            setPicking(popup);
            setExploring(true);
            close();
            window.scrollTo(0, 0);
          }}
        />
      )}
      {popup === "time" && (
        <Sheet title={t("find.departure")} close={close}>
          <button
            className="sr-choice"
            onClick={() => {
              setDepartureTime("");
              close();
            }}
          >
            {t("plan.now")}
            {!departureTime && <Check size={18} />}
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDepartureTime(schedule);
              close();
            }}
          >
            <label className="label mt-4" htmlFor="departureTime">
              {t("plan.at")}
            </label>
            <input
              className="input"
              id="departureTime"
              type="datetime-local"
              required
              min={localInputValue()}
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
            />
            <button className="btn-primary mt-4 w-full">{t("common.save")}</button>
          </form>
        </Sheet>
      )}
      {popup === "seats" && (
        <Sheet title={t("book.seats")} close={close}>
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              className="sr-choice"
              onClick={() => {
                setSeats(n);
                close();
              }}
            >
              {t(n === 1 ? "plan.seat" : "plan.seats", { n })}
              {n === seats && <Check size={18} />}
            </button>
          ))}
        </Sheet>
      )}
      {popup === "max" && (
        <Sheet title={t("plan.max")} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setMaxPrice(String(new FormData(e.currentTarget).get("fare") || ""));
              close();
            }}
          >
            <label className="label" htmlFor="maxPrice">
              {t("find.maxPrice")}
            </label>
            <input name="fare" id="maxPrice" className="input" type="number" min={0} defaultValue={maxPrice} />
            <button className="btn-primary mt-4 w-full">{t("common.save")}</button>
          </form>
        </Sheet>
      )}
      {joinTarget && (
        <Sheet title={t("plan.confirmJoin")} close={() => setJoinTarget(null)}>
          <p>
            {startLabel} → {endLabel}
          </p>
          <p className="section-sub">
            {t("find.estimated")} · {fmtMMK(joinTarget.estimatedPrice ?? joinTarget.estimated_price)}
          </p>
          <button
            className="btn-primary mt-4 w-full"
            onClick={() => {
              setJoinTarget(null);
              void joinRequestMatch(joinTarget);
            }}
          >
            {t("find.join")}
          </button>
        </Sheet>
      )}
      {bookingRide ? (
        <BookingModal
          ride={bookingRide}
          balance={balance}
          initialSeats={seats}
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
