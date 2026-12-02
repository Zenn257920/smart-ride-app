"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "@/lib/auth-client";
import AuthGuard from "@/components/AuthGuard";
import { apiFetch, asArray, fmtMMK, fmtTime, rideCar, rideDriverName, rideEnd, ridePlate, rideSeatsAvailable, rideSeatsTotal, rideStart, rideTime, rideTotal, rideTripStatus, type BookingLike, type RideLike } from "@/lib/api";
import { Car, IdCard, MapPin, Navigation, Search, Ticket, Users, Wallet, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

interface BalanceRes {
  balance?: number;
  data?: { balance?: number };
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardInner />
    </AuthGuard>
  );
}

function DashboardInner() {
  const { data: session } = useSession();
  const { t } = useLanguage();
  const user = session?.user as { name?: string; user_type?: string } | undefined;
  const [balance, setBalance] = useState<number | null>(null);
  const [bookings, setBookings] = useState<BookingLike[]>([]);
  const [offers, setOffers] = useState<RideLike[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [bal, rides, bookingsRes] = await Promise.allSettled([
          apiFetch<BalanceRes>("/api/wallet/balance"),
          // D8b: the server filters to my own offers (?mine=1) — the
          // page used to download every open ride and filter
          // client-side for the "Rides I offered" count (same fix
          // Batch 5b made in my-rides).
          apiFetch<unknown>("/api/rides?mine=1"),
          // Bookings come from the dedicated endpoint now — deriving
          // them from the open-rides list was wrong (it only ever saw
          // open rides, and only those that happened to list me).
          apiFetch<unknown>("/api/bookings"),
        ]);
        if (bal.status === "fulfilled") {
          const b = bal.value;
          setBalance(typeof b.balance === "number" ? b.balance : b.data?.balance ?? null);
        }
        if (rides.status === "fulfilled") {
          setOffers(asArray<RideLike>(rides.value));
        }
        if (bookingsRes.status === "fulfilled") {
          setBookings(asArray<BookingLike>(bookingsRes.value));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : t("dash.loadError"));
      }
    })();
  }, [session?.user?.id]);

  // One account = one role, so the dashboard shows only that role's
  // content. A passenger never sees Offer (and the "become a driver"
  // card is gone entirely — becoming a driver means opening a
  // separate driver account); a driver never sees Find / Request.
  const isDriver = user?.user_type === "driver";

  const now = Date.now();
  const depOf = (b: BookingLike) => {
    const r = b.ride as RideLike | undefined;
    const d = r ? rideTime(r) : (b.departureTime ?? b.departure_time);
    return d ? new Date(d).getTime() : 0;
  };
  const upcomingBooking = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== "cancelled" && b.status !== "completed" && depOf(b) > now)
        .sort((a, b) => depOf(a) - depOf(b))[0] ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings],
  );
  const recentBookings = useMemo(
    () => [...bookings].sort((a, b) => depOf(b) - depOf(a)).slice(0, 4),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings],
  );
  const offerDep = (r: RideLike) => {
    const d = rideTime(r);
    return d ? new Date(d).getTime() : 0;
  };
  const nextOffer = useMemo(
    () =>
      offers
        .filter((r) => (r.status === "open" || r.status === "full") && offerDep(r) > now)
        .sort((a, b) => offerDep(a) - offerDep(b))[0] ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offers],
  );
  const recentOffers = useMemo(
    () => [...offers].sort((a, b) => offerDep(b) - offerDep(a)).slice(0, 4),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offers],
  );

  const cards: { href: string; icon: LucideIcon; title: string; desc: string }[] = isDriver
    ? [
        { href: "/offer-ride", icon: Car, title: t("dash.quickOffer"), desc: t("dash.quickOfferDesc") },
        { href: "/driver/dashboard", icon: IdCard, title: t("dash.quickDriver"), desc: t("dash.quickDriverDesc") },
        { href: "/my-rides", icon: Ticket, title: t("dash.quickRides"), desc: t("dash.quickRidesDesc") },
        { href: "/wallet", icon: Wallet, title: t("dash.quickWallet"), desc: t("dash.quickWalletDesc") },
      ]
    : [
        { href: "/find-ride", icon: Search, title: t("dash.quickFind"), desc: t("dash.quickFindDesc") },
        { href: "/ride-requests", icon: Users, title: t("dash.quickRequest"), desc: t("dash.quickRequestDesc") },
        { href: "/my-rides", icon: Ticket, title: t("dash.quickRides"), desc: t("dash.quickRidesDesc") },
        { href: "/wallet", icon: Wallet, title: t("dash.quickWallet"), desc: t("dash.quickWalletDesc") },
      ];

  const bookingStatus = (b: BookingLike): string => {
    if (b.status === "cancelled") return t("dash.cancelled");
    if (b.status === "completed") return t("dash.completed");
    const ride = b.ride as RideLike | undefined;
    if (ride) {
      const ts = rideTripStatus(ride);
      if (ts === "started") return t("dash.ongoing");
      if (ts === "arrived") return t("dash.statusArrived");
    }
    return depOf(b) > now ? t("dash.upcomingTag") : t("dash.completed");
  };

  const offerStatus = (r: RideLike): string => {
    if (r.status === "completed") return t("dash.completed");
    if (r.status === "cancelled") return t("dash.cancelled");
    const ts = rideTripStatus(r);
    if (ts === "started") return t("dash.ongoing");
    if (ts === "arrived") return t("dash.statusArrived");
    return offerDep(r) > now ? t("dash.upcomingTag") : t("dash.completed");
  };

  return (
    <div className="page-wrap">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("dash.greeting", { name: user?.name ? `, ${user.name}` : "" })}</h1>
          <p className="section-sub">{isDriver ? t("dash.subDriver") : t("dash.subPassenger")}</p>
        </div>
        <Link href="/wallet" className="card flex items-center gap-2 !p-3 !px-4">
          <Wallet aria-hidden className="h-5 w-5 text-forest dark:text-mint" />
          <span className="text-sm text-forest/60 dark:text-mint/60">{t("dash.walletBalance")}</span>
          <span className="text-base font-medium text-forest dark:text-mint">{balance != null ? fmtMMK(balance) : "—"}</span>
        </Link>
      </div>

      {error ? <p role="alert" className="mt-4 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}

      {/* Next ride — the hero of a taxi home screen */}
      <div className="mt-6">
        {!isDriver ? (
          upcomingBooking ? (
            <UpcomingBookingCard booking={upcomingBooking} t={t} />
          ) : (
            <div className="card flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-medium text-forest dark:text-mint">{t("dash.noUpcoming")}</h2>
                <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">{t("dash.noUpcomingSub")}</p>
              </div>
              <Link href="/find-ride" className="btn-primary w-full py-3.5 text-base sm:w-auto">{t("dash.findRideNow")}</Link>
            </div>
          )
        ) : nextOffer ? (
          <UpcomingOfferCard ride={nextOffer} t={t} />
        ) : (
          <div className="card flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-medium text-forest dark:text-mint">{t("dash.noOffer")}</h2>
              <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">{t("dash.noOfferSub")}</p>
            </div>
            <Link href="/offer-ride" className="btn-primary w-full py-3.5 text-base sm:w-auto">{t("dash.offerNow")}</Link>
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.href} href={c.href} className="card transition-shadow hover:shadow-[0_4px_24px_rgba(30,73,39,0.16)]">
              <Icon aria-hidden className="h-7 w-7 text-forest dark:text-mint" />
              <h2 className="mt-2 text-base font-medium text-forest dark:text-mint">{c.title}</h2>
              <p className="mt-0.5 text-sm text-forest/70 dark:text-mint/70">{c.desc}</p>
            </Link>
          );
        })}
      </div>

      {/* Recent rides */}
      <div className="mt-8">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-medium text-forest dark:text-mint">{isDriver ? t("dash.recentOffers") : t("dash.recentRides")}</h2>
          <Link href="/my-rides" className="text-sm font-medium text-forest underline-offset-2 hover:underline dark:text-mint">{t("dash.viewAll")}</Link>
        </div>
        <div className="card mt-3">
          {(!isDriver && recentBookings.length === 0) || (isDriver && recentOffers.length === 0) ? (
            <p className="text-sm text-forest/60 dark:text-mint/60">{t("dash.noRides")}</p>
          ) : (
            <ul className="space-y-3">
              {!isDriver
                ? recentBookings.map((b) => {
                    const ride = b.ride as RideLike | undefined;
                    const total = b.totalPrice ?? b.total_price ?? (ride ? rideTotal(ride) : null);
                    return (
                      <li key={b.id} className="flex items-center justify-between gap-3 border-b border-forest/5 pb-3 text-sm last:border-0 last:pb-0 dark:border-mint/5">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-forest dark:text-mint">
                            {ride ? `${rideStart(ride)} → ${rideEnd(ride)}` : fmtTime(b.departureTime ?? b.departure_time)}
                          </p>
                          <p className="mt-0.5 text-forest/60 dark:text-mint/60">
                            {fmtTime(ride ? rideTime(ride) : (b.departureTime ?? b.departure_time))}
                            {ride ? ` · ${rideDriverName(ride)}` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-medium text-forest dark:text-mint">{total != null ? fmtMMK(total) : "—"}</p>
                          <p className="text-xs text-forest/50 dark:text-mint/50">{bookingStatus(b)}</p>
                        </div>
                      </li>
                    );
                  })
                : recentOffers.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 border-b border-forest/5 pb-3 text-sm last:border-0 last:pb-0 dark:border-mint/5">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-forest dark:text-mint">
                          {rideStart(r)} → {rideEnd(r)}
                        </p>
                        <p className="mt-0.5 text-forest/60 dark:text-mint/60">
                          {fmtTime(rideTime(r))}
                          {rideSeatsAvailable(r) != null ? ` · ${t("card.seatsLeft", { n: rideSeatsAvailable(r) ?? 0 })}` : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-medium text-forest dark:text-mint">{rideTotal(r) != null ? fmtMMK(rideTotal(r)) : "—"}</p>
                        <p className="text-xs text-forest/50 dark:text-mint/50">{offerStatus(r)}</p>
                      </div>
                    </li>
                  ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function UpcomingBookingCard({ booking, t }: { booking: BookingLike; t: (key: string, vars?: Record<string, string | number>) => string }) {
  const ride = booking.ride as RideLike | undefined;
  const trip = ride ? rideTripStatus(ride) : "scheduled";
  return (
    <div className="card !p-0 overflow-hidden">
      <div className="flex items-center justify-between gap-3 bg-forest px-5 py-3">
        <span className="text-sm font-medium text-mint">
          {trip === "started" ? t("dash.ongoing") : trip === "arrived" ? t("dash.statusArrived") : t("dash.upcoming")}
        </span>
        <span className="text-sm text-mint/80">{fmtTime(ride ? rideTime(ride) : (booking.departureTime ?? booking.departure_time))}</span>
      </div>
      <div className="p-5">
        <div className="flex items-start gap-2.5">
          <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-forest dark:text-mint" />
          <div className="min-w-0">
            <p className="truncate font-medium text-forest dark:text-mint">
              {ride ? `${rideStart(ride)} → ${rideEnd(ride)}` : "—"}
            </p>
            {ride ? (
              <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                {t("dash.driver")}: {rideDriverName(ride)} · {rideCar(ride)}{ridePlate(ride) ? ` · ${ridePlate(ride)}` : ""}
              </p>
            ) : null}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href="/my-rides" className="btn-primary flex-1 py-3 text-base sm:flex-none sm:px-8">
            <Navigation aria-hidden className="h-4 w-4" /> {t("dash.track")}
          </Link>
          {booking.status === "completed" ? (
            <Link href="/my-rides" className="btn-outline flex-1 py-3 sm:flex-none">{t("dash.rateDriver")}</Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function UpcomingOfferCard({ ride, t }: { ride: RideLike; t: (key: string, vars?: Record<string, string | number>) => string }) {
  const trip = rideTripStatus(ride);
  return (
    <div className="card !p-0 overflow-hidden">
      <div className="flex items-center justify-between gap-3 bg-forest px-5 py-3">
        <span className="text-sm font-medium text-mint">
          {trip === "started" ? t("dash.ongoing") : trip === "arrived" ? t("dash.statusArrived") : t("dash.nextOffer")}
        </span>
        <span className="text-sm text-mint/80">{fmtTime(rideTime(ride))}</span>
      </div>
      <div className="p-5">
        <div className="flex items-start gap-2.5">
          <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-forest dark:text-mint" />
          <div className="min-w-0">
            <p className="truncate font-medium text-forest dark:text-mint">
              {rideStart(ride)} → {rideEnd(ride)}
            </p>
            <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
              {rideSeatsAvailable(ride) != null ? `${t("card.seatsLeft", { n: rideSeatsAvailable(ride) ?? 0 })}${rideSeatsTotal(ride) != null ? ` / ${rideSeatsTotal(ride)}` : ""} · ` : ""}
              {rideTotal(ride) != null ? fmtMMK(rideTotal(ride)) : ""}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <Link href="/driver/dashboard" className="btn-primary py-3 text-base sm:px-8">{t("dash.quickDriver")}</Link>
        </div>
      </div>
    </div>
  );
}
