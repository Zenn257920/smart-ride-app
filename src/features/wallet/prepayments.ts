import type { LedgerDelta } from "./ledger";

// Leaving must never raise a remaining member’s fare above the amount paid.

/** Minimal stored price row for one ride-request member. */
export interface FrozenMemberPrice {
  fareShare: number;
  appFee: number;
  totalPrice: number;
  paidAmount: number;
}

/** A5: leaving freezes every remaining member's price at what they paid. */
export function freezePricesOnLeave(
  members: FrozenMemberPrice[],
): FrozenMemberPrice[] {
  return members.map((m) => ({
    fareShare: m.fareShare,
    appFee: m.appFee,
    totalPrice: m.totalPrice,
    paidAmount: m.paidAmount,
  }));
}

/**
 * A5 (join side): when a new rider joins and the fair split is
 * recomputed, an existing member's price may only move DOWN (with a
 * refund of the difference) — never UP. A recomputed share above what
 * the member already paid is frozen at the paid amount: nobody is
 * charged extra, and the recorded totalPrice never exceeds paidAmount,
 * so accept can never credit the driver money the passenger never paid.
 */
export function joinRepriceForMember(
  previousPaid: number,
  newPrice: number,
): { appliedPrice: number; refund: number } {
  if (newPrice < previousPaid) {
    return { appliedPrice: newPrice, refund: previousPaid - newPrice };
  }
  return { appliedPrice: previousPaid, refund: 0 };
}

/**
 * Ledger deltas for LAZY EXPIRY of an open ride request whose
 * departure has passed with no accepted driver (see
 * src/features/ride-requests/server/request-expiry.ts): every joined member is refunded their
 * full prepaid amount ('refund'). No driver was ever credited for an
 * unaccepted request, so there is no driver debit — unlike cancel of
 * an accepted ride. Zero/negative amounts are skipped. The refund is
 * exactly-once because expiry itself is gated on a guarded
 * open -> expired status update: only the read that flips the status
 * refunds, and a second read finds status 'expired' and refunds
 * nothing.
 */
export function expiryRefundDeltas(
  members: Array<{ passengerId: string; paidAmount?: number | null; totalPrice: number }>,
): LedgerDelta[] {
  return members
    .map((m) => ({
      userId: m.passengerId,
      type: "refund" as const,
      amount: m.paidAmount ?? m.totalPrice,
    }))
    .filter((d) => d.amount > 0);
}

/** Minimal prepayment ledger row needed for the held total. */
export interface PrepaymentRow {
  referenceId: string | null;
  /** Signed amount: prepayments are negative (money out). */
  amount: number;
}

/**
 * Held prepayments: the sum of the (negative) prepayment amounts
 * whose request is still open, returned as a POSITIVE total to display
 * ("held: 8,400 MMK"). Rows for accepted/cancelled requests, rows
 * with no request id, and non-negative rows are ignored.
 */
export function heldPrepaymentTotal(
  prepayments: PrepaymentRow[],
  openRequestIds: Iterable<string>,
): number {
  const open = new Set(openRequestIds);
  let held = 0;
  for (const row of prepayments) {
    if (!row.referenceId || !open.has(row.referenceId)) continue;
    if (row.amount >= 0) continue;
    held += -row.amount;
  }
  return held;
}
