"use client";

import { useAutoRefresh } from "@/features/notifications/use-auto-refresh";
import { useEffect, useState } from "react";
import { YangonCover } from "@/shared/layout/TripLayout";
import Link from "next/link";
import { useSession } from "@/features/auth/auth-client";
import { AuthGuard } from "@/features/auth/guards";
import { Banknote, Star } from "lucide-react";
import { apiFetch, asArray } from "@/shared/http";
import { rideDriverId, rideDriverName, type BookingLike, type RideLike } from "@/features/rides/ride";
import { BookingCard, OfferCard } from "@/features/rides/TripCards";
import { useLanguage } from "@/shared/i18n";
import { Modal } from "@/shared/layout/Modal";

type Tab = "upcoming" | "past";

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

  const load = useAutoRefresh(async () => {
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
    } finally {
      setLoading(false);
    }
  });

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
      const did = rideDriverId(b.ride);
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
              visibleBookings.map((booking) => {
                const driverId = rideDriverId(booking.ride);
                return (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    rating={driverId ? driverAvg[driverId] : undefined}
                    onCancel={() => setCancelTarget(booking)}
                    onRate={() => {
                      setRatingTarget(booking);
                      setRatingMsg("");
                    }}
                  />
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
              visibleOffers.map((ride) => (
                <OfferCard
                  key={ride.id}
                  ride={ride}
                  onComplete={() => completeOffer(ride)}
                  onCancel={() => cancelOffer(ride)}
                />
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
        <Modal label={t("rides.cancelTitle")}>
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
        </Modal>
      ) : null}

      {ratingTarget ? (
        <Modal label={t("rides.rateTitle")}>
          <div className="card w-full max-w-sm">
            <h2 className="text-lg font-medium">{t("rides.rateTitle")}</h2>
            <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
              {ratingTarget.ride ? rideDriverName(ratingTarget.ride) : "Driver"}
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
        </Modal>
      ) : null}
    </div>
  );
}
