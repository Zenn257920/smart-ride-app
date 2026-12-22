import type { LedgerDelta } from "../wallet/ledger";

// Wallet payouts happen at booking or acceptance. Completion records
// attendance only, including no-shows who forfeit their fare.

/** Minimal ride shape needed to decide whether completion is allowed. */
export interface CompletableRide {
  status: string;
  departureTime: Date | string;
}

/**
 * Gate for POST /api/rides/:id/complete: only rides still open/full,
 * and only once the departure time has passed. Completing early would
 * let a driver settle (and lock in no-shows) before the ride exists;
 * completing a cancelled/completed ride would be a double-settle.
 */
export function canCompleteRide(
  ride: CompletableRide,
  now: Date = new Date(),
): { ok: true } | { ok: false; error: string } {
  if (ride.status !== "open" && ride.status !== "full") {
    return {
      ok: false,
      error:
        ride.status === "completed"
          ? "Ride is already completed"
          : `Ride cannot be completed while it is ${ride.status}`,
    };
  }
  const departure =
    ride.departureTime instanceof Date
      ? ride.departureTime
      : new Date(ride.departureTime);
  if (Number.isNaN(departure.getTime())) {
    return { ok: false, error: "Ride has no valid departure time" };
  }
  if (departure.getTime() > now.getTime()) {
    return { ok: false, error: "Ride has not departed yet" };
  }
  return { ok: true };
}

/** Minimal booking shape needed for settlement. */
export interface CompletionBooking {
  id: string;
  paymentMethod: string;
  driverPayment: number;
  status: string;
}

export interface RideCompletion {
  /** Confirmed bookings that rode: -> status 'completed'. */
  completedIds: string[];
  /** Confirmed bookings marked no-show: -> status 'no_show'. */
  noShowIds: string[];
  /**
   * Ledger moves for completion. ALWAYS empty: the driver was already
   * credited fareShare at book/accept time (e-wallet) and cash never
   * touches the ledger, so there is nothing left to credit — and a
   * no-show forfeits the fare, so there is nothing to refund either.
   * The empty array is the double-credit guard: any future change
   * that puts a credit here must prove the driver was NOT already
   * credited for that booking first.
   */
  deltas: LedgerDelta[];
}

/**
 * Settle a completed ride: split confirmed bookings into rode vs
 * no-show. Only 'confirmed' bookings settle — already-cancelled ones
 * were refunded at cancel time and are skipped. Unknown no-show ids
 * (not a confirmed booking of this ride) are ignored.
 */
export function settleRideCompletion(
  bookings: CompletionBooking[],
  noShowIds: string[],
): RideCompletion {
  const noShow = new Set(noShowIds);
  const completedIds: string[] = [];
  const settledNoShowIds: string[] = [];
  for (const b of bookings) {
    if (b.status !== "confirmed") continue;
    if (noShow.has(b.id)) settledNoShowIds.push(b.id);
    else completedIds.push(b.id);
  }
  return { completedIds, noShowIds: settledNoShowIds, deltas: [] };
}

/**
 * A4: only a COMPLETED booking on a COMPLETED ride is rateable.
 * A confirmed (not yet ridden) booking must not be rateable — rating
 * before completion used to be allowed. A cancelled / no-show booking
 * is never rateable either.
 */
export function isRateableBooking(
  bookingStatus: string,
  rideStatus: string,
): { ok: true } | { ok: false; error: string } {
  if (bookingStatus !== "completed") {
    return {
      ok: false,
      error:
        bookingStatus === "confirmed"
          ? "Only completed bookings can be rated — this ride has not finished yet"
          : `Only completed bookings can be rated (booking is ${bookingStatus})`,
    };
  }
  if (rideStatus !== "completed") {
    return {
      ok: false,
      error: "Only completed rides can be rated — this ride has not finished yet",
    };
  }
  return { ok: true };
}

/** A6: a ride / ride request may only be created for a future departure. */
export function isFutureDeparture(
  departureTime: Date | string,
  now: Date = new Date(),
): boolean {
  const departure =
    departureTime instanceof Date ? departureTime : new Date(departureTime);
  if (Number.isNaN(departure.getTime())) return false;
  return departure.getTime() > now.getTime();
}

/**
 * A7: what the driver actually kept — completed 'ride_earning' rows
 * MINUS completed 'adjustment' debits (refunds / fair-split repricing
 * / cancels). Summing ride_earning alone overstates earnings after any
 * refund. Adjustment rows are negative by construction; both inputs
 * are plain amounts so the route can pass its two queries straight in.
 */
export function driverNetEarnings(
  earningAmounts: number[],
  adjustmentAmounts: number[],
): number {
  return (
    earningAmounts.reduce((sum, a) => sum + a, 0) +
    adjustmentAmounts.reduce((sum, a) => sum + a, 0)
  );
}
