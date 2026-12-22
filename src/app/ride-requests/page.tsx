"use client";

import {
  REQUEST_LIST_FALLBACK_MS,
  useAutoRefresh,
} from "@/features/notifications/use-auto-refresh";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useSession } from "@/features/auth/auth-client";
import AuthGuard from "@/features/auth/AuthGuard";
import RoleGuard from "@/features/auth/RoleGuard";
import BookingModal from "@/features/rides/BookingModal";
import RequestReceipt from "@/features/ride-requests/RequestReceipt";
import LocationField from "@/features/maps/LocationField";
import PricePreview from "@/features/rides/PricePreview";
import { RefreshCw } from "lucide-react";
import { buildRequestReceipt, type RequestReceiptData } from "@/features/ride-requests/receipt";
import { TripBanner, YangonCover } from "@/shared/layout/TripLayout";
import { readTripDraft } from "@/features/rides/trip-draft";
import { useLanguage } from "@/shared/i18n/i18n";
import { apiFetch, asArray } from "@/shared/http";
import { fmtMMK, fmtTime, localInputValue } from "@/shared/format";
import { YANGON } from "@/features/maps/directions";
import type { RideLike } from "@/features/rides/ride";
import type { RideRequestLike } from "@/features/ride-requests/request";
import { useTripLocations } from "@/features/maps/use-trip-locations";
import { isFutureDeparture } from "@/features/rides/settlement";
import { JoinRequestDialog } from "@/features/ride-requests/JoinRequestDialog";
import { RequestCard } from "@/features/ride-requests/RequestCard";

const RideMap = dynamic(() => import("@/features/maps/RideMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">Loading map…</div>
  ),
});

type Tab = "all" | "create" | "mine";

export default function RideRequestsPage() {
  const { t } = useLanguage();
  return (
    <AuthGuard>
      <RoleGuard allow={["passenger"]} redirectTo="/driver/dashboard" message={t("req.roleMsg")}>
        <RideRequestsInner />
      </RoleGuard>
    </AuthGuard>
  );
}

function RideRequestsInner() {
  const router = useRouter();
  const { data: session } = useSession();
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>("all");
  const [requests, setRequests] = useState<RideRequestLike[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // Payment receipt (create + join): built from the API response +
  // a fresh wallet balance, replacing the old one-line notices that
  // showed no amounts.
  const [receipt, setReceipt] = useState<RequestReceiptData | null>(null);

  // Create form
  const {
    start, end, startLabel, endLabel, startField, endField, resolveLocations,
    clearLocations,
  } = useTripLocations();
  const { onSelect: selectStart } = startField;
  const { onSelect: selectEnd } = endField;
  const [departureTime, setDepartureTime] = useState(() => localInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [balance, setBalance] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  // Unified matching: before creating, check whether an offered ride
  // already covers this route/time (GET /api/rides/search — no new
  // endpoint). If so, show the rides inline with Book buttons and
  // let the user book one OR create the request anyway (never blocked).
  const [existingOffers, setExistingOffers] = useState<RideLike[]>([]);
  const [checkingOffers, setCheckingOffers] = useState(false);
  const [bookingOffer, setBookingOffer] = useState<RideLike | null>(null);

  useEffect(() => {
    const trip = readTripDraft("request");
    if (!trip) return;
    setTab("create");
    selectStart(trip.start);
    selectEnd(trip.end);
    if (trip.departure) setDepartureTime(trip.departure);
    sessionStorage.removeItem("sr-request");
  }, [selectStart, selectEnd]);

  // Join modal
  const [joining, setJoining] = useState<RideRequestLike | null>(null);

  const load = useAutoRefresh(async (trigger) => {
    try {
      const data = await apiFetch<unknown>("/api/ride-requests");
      setRequests(asArray<RideRequestLike>(data));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("req.loadFail"));
    }
    // Only the open list needs a periodic check. Refresh the wallet on
    // entry, resume, push or an action, and reuse that value for receipts.
    if (trigger === "fallback") return null;
    try {
      const b = await apiFetch<{ balance?: number }>("/api/wallet/balance");
      const amount = typeof b.balance === "number" ? b.balance : null;
      setBalance(amount);
      return amount;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, REQUEST_LIST_FALLBACK_MS);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const myId = session?.user?.id;
  const mine = requests.filter((r) => (r.passengerId ?? r.passenger_id) === myId);
  const shown = tab === "mine" ? mine : requests;

  async function createRequest(e?: React.FormEvent | React.MouseEvent, force = false) {
    e?.preventDefault();
    setCreateError("");
    setNotice("");
    const locations = await resolveLocations(t("find.from"), t("find.to"));
    if ("missing" in locations) {
      setCreateError(t("req.missing", { missing: locations.missing }));
      return;
    }
    if (!isFutureDeparture(departureTime)) {
      setCreateError("Departure time must be in the future.");
      return;
    }
    // Unified matching: check for an already-offered ride first.
    // force=true is the "create the request anyway" button — the
    // check never blocks creation.
    if (!force) {
      setCheckingOffers(true);
      try {
        const q = new URLSearchParams({
          startLat: String(locations.start.lat),
          startLng: String(locations.start.lng),
          endLat: String(locations.end.lat),
          endLng: String(locations.end.lng),
          departureTime: new Date(departureTime).toISOString(),
        });
        const data = await apiFetch<unknown>(`/api/rides/search?${q.toString()}`);
        const raw = asArray<Record<string, unknown>>(data);
        const offers = raw.map((m) => {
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
        });
        if (offers.length > 0) {
          setExistingOffers(offers);
          setCheckingOffers(false);
          return;
        }
      } catch {
        // Search failing must not block creating the request.
        setExistingOffers([]);
      } finally {
        setCheckingOffers(false);
      }
    }
    setExistingOffers([]);
    setCreating(true);
    try {
      const data = await apiFetch<unknown>("/api/ride-requests", {
        method: "POST",
        body: JSON.stringify({
          startLabel,
          startLat: locations.start.lat,
          startLng: locations.start.lng,
          endLabel,
          endLat: locations.end.lat,
          endLng: locations.end.lng,
          departureTime: new Date(departureTime).toISOString(),
        }),
      });
      // Fresh balance after the prepayment, so the receipt can show
      // before (after + prepaid) and after.
      const balanceAfter = await load();
      const built = balanceAfter != null ? buildRequestReceipt("create", data, balanceAfter) : null;
      if (built) setReceipt(built);
      clearLocations();
      setTab("mine");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : t("req.createFail"));
    } finally {
      setCreating(false);
    }
  }

  async function handleJoined(data: unknown) {
    const balanceAfter = await load();
    const built = balanceAfter != null ? buildRequestReceipt("join", data, balanceAfter) : null;
    if (built) setReceipt(built);
    setJoining(null);
  }

  async function leaveRequest(id: string) {
    setNotice("");
    setError("");
    try {
      const data = await apiFetch<{ refunded?: number }>(`/api/ride-requests/${id}/leave`, { method: "POST", body: JSON.stringify({}) });
      const refunded = typeof data.refunded === "number" ? data.refunded : 0;
      setNotice(refunded > 0 ? t("req.leftRefund", { amount: fmtMMK(refunded) }) : t("req.left"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("req.leaveFail"));
    }
  }

  async function cancelRequest(id: string) {
    setNotice("");
    setError("");
    try {
      const data = await apiFetch<{ refunded?: number; totalRefunded?: number }>(`/api/ride-requests/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const refunded = typeof data.refunded === "number" ? data.refunded : 0;
      const totalRefunded = typeof data.totalRefunded === "number" ? data.totalRefunded : 0;
      setNotice(
        refunded > 0
          ? t("req.cancelledRefund", {
              amount: fmtMMK(refunded),
              total: totalRefunded > refunded ? t("req.cancelledTotal", { total: fmtMMK(totalRefunded) }) : "",
            })
          : t("req.cancelled"),
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("req.cancelFail"));
    }
  }

  const markers = [
    ...(start ? [{ lat: start.lat, lng: start.lng, label: `Start: ${startLabel}`, color: "green" as const }] : []),
    ...(end ? [{ lat: end.lat, lng: end.lng, label: `End: ${endLabel}`, color: "dark" as const }] : []),
  ];

  return (
    <div className="sr-workspace">
      {tab === "create" ? (
        <RideMap
          center={start ?? YANGON}
          markers={markers}
          onPick={(lat, lng) => {
            if (!start) {
              startField.onSelect({ lat, lng, label: t("req.pickedOnMap") });
            } else if (!end) {
              endField.onSelect({ lat, lng, label: t("req.pickedOnMap") });
            }
          }}
          planner
        />
      ) : (
        <YangonCover />
      )}
      <section className="sr-panel sr-forms">
        <TripBanner title={t("nav.requests")} />
        <div className="sr-body">
          {notice ? <p className="mt-4 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{notice}</p> : null}
          {error ? (
            <p role="alert" className="mt-4 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
              {error}
            </p>
          ) : null}

          <div className="sr-tabs">
            {(["all", "create", "mine"] as const).map((tb) => (
              <button key={tb} type="button" onClick={() => setTab(tb)} aria-pressed={tab === tb} className="text-sm">
                {tb === "all"
                  ? t("req.allTab", { n: requests.length })
                  : tb === "create"
                    ? t("req.createTab")
                    : t("req.mineTab", { n: mine.length })}
              </button>
            ))}
            <button type="button" onClick={refresh} disabled={refreshing} aria-label={t("req.refresh")}>
              <RefreshCw aria-hidden className={refreshing ? "mx-auto h-4 w-4 animate-spin" : "mx-auto h-4 w-4"} />
            </button>
          </div>

          {tab === "create" ? (
            <form onSubmit={createRequest} className="mt-5 space-y-4">
              <div className="space-y-4">
                <LocationField
                  id="reqStartLocation"
                  label={t("find.from")}
                  {...startField}
                />
                <LocationField
                  id="reqEndLocation"
                  label={t("find.to")}
                  {...endField}
                />
                <div>
                  <label htmlFor="reqDepartureTime" className="label">
                    {t("find.departure")}
                  </label>
                  <input
                    id="reqDepartureTime"
                    className="input"
                    type="datetime-local"
                    min={localInputValue(new Date())}
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    required
                  />
                </div>
                <p className="rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">
                  {t("req.prepayment", { balance: balance != null ? fmtMMK(balance) : "—" })}
                </p>
                {createError ? (
                  <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
                    {createError}
                  </p>
                ) : null}
                <button type="submit" disabled={creating || checkingOffers} className="btn-primary w-full py-3.5 text-base">
                  {checkingOffers ? t("req.checkingOffers") : creating ? t("req.creating") : t("req.createBtn")}
                </button>
                {existingOffers.length > 0 ? (
                  <div className="rounded-[12px] border-2 border-forest/20 p-3 dark:border-mint/25">
                    <p className="text-sm font-medium">{t("req.existingTitle")}</p>
                    <p className="mt-1 text-xs text-forest/60 dark:text-mint/60">{t("req.existingSub")}</p>
                    <div className="mt-3 space-y-3">
                      {existingOffers.map((offer) => (
                        <div key={offer.id} className="rounded-[12px] bg-mint-soft p-3 dark:bg-[#1E1E1E]">
                          <p className="text-sm font-medium">
                            {offer.startLabel ?? offer.start_label} → {offer.endLabel ?? offer.end_label}
                          </p>
                          <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                            {fmtTime(offer.departureTime ?? offer.departure_time)} · {offer.driverName ?? offer.driver_name ?? "Driver"}
                            {(offer.carModel ?? offer.car_model) ? ` · ${offer.carModel ?? offer.car_model}` : ""} ·{" "}
                            {fmtMMK(offer.totalPrice ?? offer.total_price ?? offer.discountedPrice ?? offer.discounted_price)}
                          </p>
                          <button type="button" className="btn-primary mt-2 w-full py-3.5" onClick={() => setBookingOffer(offer)}>
                            {t("req.bookBtn")}
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn-outline mt-3 w-full py-3.5"
                      disabled={creating}
                      onClick={(e) => createRequest(e, true)}
                    >
                      {t("req.createAnyway")}
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="min-w-0">
                <div className="mt-4">
                  <PricePreview start={start} end={end} label={t("price.estimate")} />
                </div>
              </div>
            </form>
          ) : (
            <div className="mt-5">
              {loading ? (
                <p className="text-sm text-forest/60 dark:text-mint/60">{t("req.loading")}</p>
              ) : shown.length === 0 ? (
                <div className="card">
                  <p className="text-sm text-forest/70 dark:text-mint/70">{tab === "mine" ? t("req.noMine") : t("req.noOpen")}</p>
                </div>
              ) : (
                <div className="sr-trip-list">
                  {shown.map((req) => {
                    const isMine = (req.passengerId ?? req.passenger_id) === myId;
                    const joined = (req.passengers ?? []).some((p) => (p.passengerId ?? p.passenger_id ?? p.id) === myId);
                    return (
                      <RequestCard key={req.id} request={req} badge={req.status ?? "open"} showPrepayment>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {!isMine && !joined && req.status === "open" ? (
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => setJoining(req)}
                            >
                              {t("req.join")}
                            </button>
                          ) : null}
                          {joined && !isMine ? (
                            <button type="button" className="btn-outline" onClick={() => leaveRequest(req.id)}>
                              {t("req.leave")}
                            </button>
                          ) : null}
                          {isMine ? (
                            <button type="button" className="btn-outline" onClick={() => cancelRequest(req.id)}>
                              {t("req.cancelReq")}
                            </button>
                          ) : null}
                        </div>
                      </RequestCard>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {joining && (
            <JoinRequestDialog request={joining} onClose={() => setJoining(null)} onJoined={handleJoined} />
          )}
          {bookingOffer ? (
            <BookingModal
              ride={bookingOffer}
              balance={balance}
              pickup={start}
              dropoff={end}
              onClose={() => setBookingOffer(null)}
              onBooked={() => {
                setBookingOffer(null);
                setExistingOffers([]);
                router.push("/my-rides");
              }}
            />
          ) : null}

          {receipt ? (
            <RequestReceipt
              receipt={receipt}
              onViewRequest={() => {
                setReceipt(null);
                setTab("mine");
              }}
              onClose={() => setReceipt(null)}
            />
          ) : null}
        </div>
      </section>
    </div>
  );
}
