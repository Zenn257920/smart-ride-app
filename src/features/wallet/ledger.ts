/**
 * Ledger invariants (balance = SUM(wallet_transactions.amount)):
 * - A passenger's totalPrice = fareShare + appFee (5%). The driver is
 *   credited ONLY the fareShare ('ride_earning'); the 5% app fee is
 *   credited to the ADMIN wallet ('app_fee', see src/features/wallet/server/admin-wallet)
 *   at the same moment the driver is paid — book time for a direct
 *   booking, accept time for a ride request. When a fee is refunded to
 *   a passenger (cancel, fair-split reprice) the admin wallet is
 *   debited the same fee portion back, so the admin balance always
 *   equals the fees the app has actually kept. Cash fares move no
 *   wallet money at all, so no fee is ever credited for them.
 * - Every driver debit on a refund / cancel MUST be the fare portion
 *   only (see splitRefund). Debiting the full totalPrice short-changes
 *   the driver by the fee portion (A2: 173 MMK on the worked example).
 * - bookings.driverPayment MUST always equal the fareShare the driver
 *   was actually credited. The book route's fair-split refund updates
 *   it (see repricedBookingAmounts); the cancel routes debit exactly
 *   driverPayment, so a stale value would over-debit the driver.
 * - At ride-request accept the driver is credited fareShare per member
 *   (A1) and the admin is credited appFee per member. Members already
 *   paid totalPrice as 'prepayment' when creating/joining, so accept
 *   moves no passenger money — it only releases the fare part to the
 *   driver and the fee part to the admin. Cancel then reverses exactly
 *   what accept credited, so accept-then-cancel leaves the driver AND
 *   the admin at 0 for that booking.
 */

import type { WalletTxType } from "./server/wallet";

/** One ledger row's amount, before the route adds its description. */
export interface LedgerDelta {
  userId: string;
  type: WalletTxType;
  /** Signed amount: negative = money out, positive = money in. */
  amount: number;
}

/** Split of a refund into the part the driver bears vs the app's fee. */
export interface RefundSplit {
  /** What the passenger gets back: old totalPrice - new totalPrice. */
  refundTotal: number;
  /** Fare reduction — the ONLY part ever debited from the driver. */
  farePortion: number;
  /** App-fee reduction — absorbed by the app's implicit take, never by
   * the driver. refundTotal = farePortion + feePortion, always. */
  feePortion: number;
}

/**
 * Split a repricing refund (fare + fee) into its fare and fee parts.
 *
 * Worked example from the review (13.8 km, base 8,400, two full-route
 * riders): first rider was 8,400 fare + 420 fee = 8,820; fair split is
 * 4,200 fare + 210 fee = 4,410. Refund 4,410 = 4,200 fare + 210 fee.
 * The old code debited the driver the whole 4,410, leaving the driver
 * 210 MMK short; the correct driver debit is 4,200.
 */
export function splitRefund(
  oldFareShare: number,
  oldAppFee: number,
  newFareShare: number,
  newAppFee: number,
): RefundSplit {
  const refundTotal =
    oldFareShare + oldAppFee - (newFareShare + newAppFee);
  if (refundTotal <= 0) {
    return { refundTotal: 0, farePortion: 0, feePortion: 0 };
  }
  // The fee is floor(fare * 5%), so it can only fall when the fare falls;
  // the fare portion is the fare drop, the rest of the refund is the fee.
  const farePortion = Math.max(0, oldFareShare - newFareShare);
  const feePortion = refundTotal - farePortion;
  return { refundTotal, farePortion, feePortion };
}

/**
 * Driver credit at ride-request accept (A1): +fareShare per member
 * ('ride_earning'). Passengers already prepaid, so there is no
 * passenger move here — accept only releases the fare part to the
 * driver. Zero/negative shares are skipped.
 */
export function acceptDriverDeltas(
  driverId: string,
  fareShares: number[],
): LedgerDelta[] {
  return fareShares
    .filter((s) => s > 0)
    .map((amount) => ({ userId: driverId, type: "ride_earning" as const, amount }));
}

/**
 * Admin fee credit at ride-request accept (2026-12-02): +appFee per
 * member ('app_fee' on the admin wallet). Pairs with
 * acceptDriverDeltas — the fee part of the same prepaid amounts.
 * Zero/negative fees are skipped. The caller passes null when no admin
 * account exists yet; then no fee rows are produced and the fee stays
 * implicit for those bookings, exactly as before this change.
 */
export function acceptFeeDeltas(
  adminId: string | null,
  appFees: number[],
): LedgerDelta[] {
  if (!adminId) return [];
  return appFees
    .filter((f) => f > 0)
    .map((amount) => ({ userId: adminId, type: "app_fee" as const, amount }));
}

/**
 * Ledger deltas for cancelling one confirmed booking: the passenger is
 * refunded the full totalPrice, the driver is debited exactly
 * driverPayment — which, by the driverPayment invariant above, is the
 * fareShare the driver was credited at book/accept time. The admin
 * wallet is debited the full appFee back (the fee was credited to it
 * when the driver was paid). Cash bookings move no wallet money, so
 * they produce no deltas. Pass adminId as null when no admin account
 * exists — then no fee row is produced.
 */
export function cancelBookingDeltas(
  booking: {
    passengerId: string;
    totalPrice: number;
    driverPayment: number;
    paymentMethod: string;
    appFee?: number;
  },
  driverId: string,
  adminId?: string | null,
): LedgerDelta[] {
  if (booking.paymentMethod === "cash") return [];
  const deltas: LedgerDelta[] = [
    { userId: booking.passengerId, type: "refund" as const, amount: booking.totalPrice },
    { userId: driverId, type: "adjustment" as const, amount: -booking.driverPayment },
  ];
  if (adminId && (booking.appFee ?? 0) > 0) {
    deltas.push({ userId: adminId, type: "app_fee" as const, amount: -booking.appFee! });
  }
  return deltas;
}

/**
 * Ledger deltas for a fair-split refund to an earlier rider (a new
 * rider joined and the earlier rider's share dropped): the passenger
 * gets the full refundTotal back, the driver is debited ONLY the fare
 * portion — never the fee portion — and the admin wallet is debited
 * the fee portion back. Cash riders produce no deltas (their booking
 * amounts are still repriced by the caller).
 */
export function fairSplitRefundDeltas(
  passengerId: string,
  driverId: string,
  split: RefundSplit,
  isCash: boolean,
  adminId?: string | null,
): LedgerDelta[] {
  if (isCash || split.refundTotal <= 0) return [];
  const deltas: LedgerDelta[] = [
    { userId: passengerId, type: "refund" as const, amount: split.refundTotal },
    { userId: driverId, type: "adjustment" as const, amount: -split.farePortion },
  ];
  if (adminId && split.feePortion > 0) {
    deltas.push({ userId: adminId, type: "app_fee" as const, amount: -split.feePortion });
  }
  return deltas;
}

/**
 * Booking amounts after a fair-split reprice. driverPayment is set to
 * the new fareShare — never left at the old value — so a later cancel
 * debits exactly what the driver still holds for this booking.
 */
export function repricedBookingAmounts(breakdown: {
  fareShare: number;
  appCommissionPerPassenger: number;
  passengerPrice: number;
}): {
  fareShare: number;
  appFee: number;
  totalPrice: number;
  driverPayment: number;
} {
  return {
    fareShare: breakdown.fareShare,
    appFee: breakdown.appCommissionPerPassenger,
    totalPrice: breakdown.passengerPrice,
    driverPayment: breakdown.fareShare,
  };
}

/** Per-seat booking amounts (the segment price search shows). */
export interface PerSeatAmounts {
  fareShare: number;
  appFee: number;
  totalPrice: number;
  driverPayment: number;
}

/**
 * Scale per-seat amounts to a booking of `seats` seats. Every amount
 * scales linearly, so the ledger invariants (total = fare + fee,
 * driverPayment = fare) hold for any seat count.
 */
export function multiSeatAmounts(
  perSeat: PerSeatAmounts,
  seats: number,
): PerSeatAmounts {
  return {
    fareShare: perSeat.fareShare * seats,
    appFee: perSeat.appFee * seats,
    totalPrice: perSeat.totalPrice * seats,
    driverPayment: perSeat.driverPayment * seats,
  };
}
