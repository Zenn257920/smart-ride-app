import type { LedgerDelta } from "./ledger";

// Confirmed bookings allow a partial refund in the final three hours.
// Open requests have their own cancellation deadline.

/** Free-cancellation deadline: hours before departure. */
export const FREE_CANCELLATION_HOURS = 3;
/** Late-cancel refund: fraction of the fareShare returned to the passenger. */
export const LATE_CANCEL_FARE_REFUND_RATE = 0.5;

/** Outcome of the cancellation-policy gate for one departure time. */
export type CancelPolicy =
  | { allowed: true; kind: "free" }
  | { allowed: true; kind: "partial" }
  | { allowed: false; error: string };

/**
 * Which cancellation rule applies at `now` for a ride departing at
 * `departureTime`. After departure nothing may be cancelled — the ride
 * must be completed instead (A4).
 */
export function cancelPolicy(
  departureTime: Date | string,
  now: Date = new Date(),
): CancelPolicy {
  const departure =
    departureTime instanceof Date ? departureTime : new Date(departureTime);
  if (Number.isNaN(departure.getTime())) {
    return { allowed: false, error: "Ride has no valid departure time" };
  }
  if (departure.getTime() <= now.getTime()) {
    return {
      allowed: false,
      error:
        "This ride has already departed and cannot be cancelled — it should be completed instead",
    };
  }
  const hoursUntil = (departure.getTime() - now.getTime()) / (1000 * 60 * 60);
  if (hoursUntil > FREE_CANCELLATION_HOURS) return { allowed: true, kind: "free" };
  return { allowed: true, kind: "partial" };
}

/** The partial (inside-3-hours) refund split for one booking. */
export interface PartialRefund {
  /** What the passenger gets back: refunded fare half + full app fee. */
  refundTotal: number;
  /** Fare half returned to the passenger — also the passenger-canceller
   * driver debit. floor() so refunded + retained always equals the fare. */
  refundedFare: number;
  /** Fare half the driver keeps on a passenger late-cancel. */
  retainedFare: number;
  /** The app fee, refunded in full on every cancel (never a driver debit). */
  feePortion: number;
}

export function partialCancelRefund(
  fareShare: number,
  appFee: number,
): PartialRefund {
  const refundedFare = Math.floor(fareShare * LATE_CANCEL_FARE_REFUND_RATE);
  const retainedFare = fareShare - refundedFare;
  return {
    refundTotal: refundedFare + appFee,
    refundedFare,
    retainedFare,
    feePortion: appFee,
  };
}

/**
 * Ledger deltas for cancelling one confirmed booking under a policy.
 *
 * - kind "free": identical to cancelBookingDeltas — passenger +totalPrice,
 *   driver -driverPayment, admin -appFee.
 * - kind "partial", canceller "passenger": passenger gets the partial
 *   refund (half fare + full fee), driver is debited only the refunded
 *   fare half and keeps the rest, admin is debited the full appFee.
 * - kind "partial", canceller "driver": passenger gets the SAME partial
 *   refund, but the driver is debited the FULL driverPayment — the
 *   cancelling driver keeps nothing — and the admin is debited the
 *   full appFee. The retained fare half stays implicit (no ledger row
 *   owns it), exactly as before the admin wallet existed.
 * - cash bookings: no deltas under any policy.
 *
 * The caller is responsible for the departure gate (cancelPolicy) and
 * for reporting the passenger refund (see passengerRefundForPolicy).
 */
export function cancelBookingDeltasForPolicy(
  booking: {
    passengerId: string;
    fareShare: number;
    appFee: number;
    totalPrice: number;
    driverPayment: number;
    paymentMethod: string;
  },
  driverId: string,
  policy: { kind: "free" | "partial" },
  canceller: "passenger" | "driver",
  adminId?: string | null,
): LedgerDelta[] {
  if (booking.paymentMethod === "cash") return [];
  const deltas: LedgerDelta[] = [];
  if (policy.kind === "free") {
    deltas.push(
      { userId: booking.passengerId, type: "refund" as const, amount: booking.totalPrice },
      { userId: driverId, type: "adjustment" as const, amount: -booking.driverPayment },
    );
  } else {
    const partial = partialCancelRefund(booking.fareShare, booking.appFee);
    const driverDebit =
      canceller === "driver" ? booking.driverPayment : partial.refundedFare;
    deltas.push(
      { userId: booking.passengerId, type: "refund" as const, amount: partial.refundTotal },
      { userId: driverId, type: "adjustment" as const, amount: -driverDebit },
    );
  }
  // The passenger is refunded the FULL app fee on every cancel (free
  // and partial alike), so the admin wallet gives the full fee back.
  if (adminId && booking.appFee > 0) {
    deltas.push({ userId: adminId, type: "app_fee" as const, amount: -booking.appFee });
  }
  return deltas;
}

/** The amount the passenger is refunded for a cancel under a policy (0 for cash). */
export function passengerRefundForPolicy(
  booking: {
    fareShare: number;
    appFee: number;
    totalPrice: number;
    paymentMethod: string;
  },
  policy: { kind: "free" | "partial" },
): number {
  if (booking.paymentMethod === "cash") return 0;
  if (policy.kind === "free") return booking.totalPrice;
  return partialCancelRefund(booking.fareShare, booking.appFee).refundTotal;
}
