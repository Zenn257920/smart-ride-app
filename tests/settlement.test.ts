import { describe, expect, test } from "vitest";
import {
  acceptDriverDeltas,
  acceptFeeDeltas,
  cancelBookingDeltas,
  fairSplitRefundDeltas,
  splitRefund,
  type LedgerDelta,
} from "../src/features/wallet/ledger";
import { cancelBookingDeltasForPolicy } from "../src/features/wallet/cancellation";
import { canCompleteRide, settleRideCompletion } from "../src/features/rides/settlement";

/** Sum of ledger moves for one user — balance = SUM(amount). */
function balanceOf(moves: LedgerDelta[], userId: string): number {
  return moves
    .filter((m) => m.userId === userId)
    .reduce((sum, m) => sum + m.amount, 0);
}

// Worked example from the review: 13.8 km ride, two full-route riders.
// Each pays 4,410 (fare 4,200 + fee 210); the driver holds 4,200 each.
const DRIVER = "driver-1";
const RIDER_1 = "rider-1";
const RIDER_2 = "rider-2";
const FARE = 4200;
const FEE = 210;
const TOTAL = 4410;

const PAST = new Date("2026-11-22T10:00:00.000Z");
const FUTURE = new Date("2026-11-23T10:00:00.000Z");
const NOW = new Date("2026-11-22T12:00:00.000Z");

describe("D1: canCompleteRide gate", () => {
  test("open ride past departure can be completed", () => {
    expect(canCompleteRide({ status: "open", departureTime: PAST }, NOW)).toEqual({ ok: true });
  });

  test("full ride past departure can be completed", () => {
    expect(canCompleteRide({ status: "full", departureTime: PAST }, NOW)).toEqual({ ok: true });
  });

  test("complete before departure is rejected", () => {
    const res = canCompleteRide({ status: "open", departureTime: FUTURE }, NOW);
    expect(res).toEqual({ ok: false, error: "Ride has not departed yet" });
  });

  test("already-completed ride cannot be completed again", () => {
    expect(canCompleteRide({ status: "completed", departureTime: PAST }, NOW)).toEqual({
      ok: false,
      error: "Ride is already completed",
    });
  });

  test("cancelled ride cannot be completed", () => {
    const res = canCompleteRide({ status: "cancelled", departureTime: PAST }, NOW);
    expect(res.ok).toBe(false);
  });
});

describe("D1: settleRideCompletion splits rode vs no-show, moves no money", () => {
  const confirmed = [
    { id: "b1", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" },
    { id: "b2", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" },
  ];

  test("happy path: all confirmed bookings complete, deltas empty", () => {
    const res = settleRideCompletion(confirmed, []);
    expect(res.completedIds).toEqual(["b1", "b2"]);
    expect(res.noShowIds).toEqual([]);
    expect(res.deltas).toEqual([]);
  });

  test("no-show booking goes to noShowIds, the other still completes", () => {
    const res = settleRideCompletion(confirmed, ["b2"]);
    expect(res.completedIds).toEqual(["b1"]);
    expect(res.noShowIds).toEqual(["b2"]);
    expect(res.deltas).toEqual([]);
  });

  test("already-cancelled bookings are skipped, unknown no-show ids ignored", () => {
    const mixed = [
      ...confirmed,
      { id: "b3", paymentMethod: "ewallet", driverPayment: FARE, status: "cancelled" },
    ];
    const res = settleRideCompletion(mixed, ["b3", "does-not-exist"]);
    expect(res.completedIds).toEqual(["b1", "b2"]);
    expect(res.noShowIds).toEqual([]);
    expect(res.deltas).toEqual([]);
  });

  test("cash bookings settle the same way, with no ledger moves", () => {
    const cash = [
      { id: "b1", paymentMethod: "cash", driverPayment: FARE, status: "confirmed" },
    ];
    const res = settleRideCompletion(cash, []);
    expect(res.completedIds).toEqual(["b1"]);
    expect(res.deltas).toEqual([]);
  });
});

describe("D1: no double-credit — driver total after accept -> complete is unchanged", () => {
  test("direct booking: book credits the driver, complete credits nothing more", () => {
    const moves: LedgerDelta[] = [];
    // Book: rider pays 4,410, driver credited 4,200.
    moves.push({ userId: RIDER_1, type: "ride_payment", amount: -TOTAL });
    moves.push({ userId: DRIVER, type: "ride_earning", amount: FARE });
    expect(balanceOf(moves, DRIVER)).toBe(FARE);

    // Complete: settlement produces no deltas.
    const settlement = settleRideCompletion(
      [{ id: "b1", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" }],
      [],
    );
    moves.push(...settlement.deltas);
    expect(balanceOf(moves, DRIVER)).toBe(FARE);
    expect(balanceOf(moves, RIDER_1)).toBe(-TOTAL);
  });

  test("ride-request flow: prepay + accept credits the driver, complete adds nothing", () => {
    const moves: LedgerDelta[] = [];
    // Create/join: each member prepays 4,410.
    for (const rider of [RIDER_1, RIDER_2]) {
      moves.push({ userId: rider, type: "prepayment", amount: -TOTAL });
    }
    // Accept: driver credited fareShare per member.
    moves.push(...acceptDriverDeltas(DRIVER, [FARE, FARE]));
    expect(balanceOf(moves, DRIVER)).toBe(FARE * 2);

    // Complete both bookings: no further deltas.
    const settlement = settleRideCompletion(
      [
        { id: "b1", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" },
        { id: "b2", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" },
      ],
      [],
    );
    moves.push(...settlement.deltas);
    expect(balanceOf(moves, DRIVER)).toBe(FARE * 2);
    expect(balanceOf(moves, RIDER_1)).toBe(-TOTAL);
    expect(balanceOf(moves, RIDER_2)).toBe(-TOTAL);
    // App's implicit take is still just the two fees: 247 + 247.
    const paid = TOTAL * 2;
    expect(paid - balanceOf(moves, DRIVER)).toBe(FEE * 2);
  });

  test("completing twice is impossible at the ledger level: a second settle finds nothing confirmed", () => {
    const first = settleRideCompletion(
      [{ id: "b1", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" }],
      [],
    );
    expect(first.completedIds).toEqual(["b1"]);
    // After the first completion the booking is 'completed', so a
    // second settle over the same row settles nothing.
    const second = settleRideCompletion(
      [{ id: "b1", paymentMethod: "ewallet", driverPayment: FARE, status: "completed" }],
      [],
    );
    expect(second.completedIds).toEqual([]);
    expect(second.deltas).toEqual([]);
  });
});

describe("D1: no-show handling — driver keeps the fare, passenger is not refunded", () => {
  test("no-show e-wallet passenger: no refund delta, driver keeps fareShare", () => {
    const moves: LedgerDelta[] = [];
    // Request flow: prepay, then accept credits the driver.
    moves.push({ userId: RIDER_1, type: "prepayment", amount: -TOTAL });
    moves.push({ userId: RIDER_2, type: "prepayment", amount: -TOTAL });
    moves.push(...acceptDriverDeltas(DRIVER, [FARE, FARE]));
    expect(balanceOf(moves, DRIVER)).toBe(FARE * 2);

    // Complete with rider-2 as no-show: no deltas at all.
    const settlement = settleRideCompletion(
      [
        { id: "b1", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" },
        { id: "b2", paymentMethod: "ewallet", driverPayment: FARE, status: "confirmed" },
      ],
      ["b2"],
    );
    expect(settlement.noShowIds).toEqual(["b2"]);
    moves.push(...settlement.deltas);

    // Driver keeps BOTH fares (rider-2's fare is forfeited, not refunded).
    expect(balanceOf(moves, DRIVER)).toBe(FARE * 2);
    // Rider-2 gets nothing back; rider-1 paid the fair price.
    expect(balanceOf(moves, RIDER_2)).toBe(-TOTAL);
    expect(balanceOf(moves, RIDER_1)).toBe(-TOTAL);
  });

  test("no-show differs from cancel: cancel refunds in full and debits the driver", () => {
    // Same starting point (accept credited the driver 4,200), but a
    // cancel reverses it — the no-show path above does not.
    const moves: LedgerDelta[] = [
      { userId: RIDER_1, type: "prepayment", amount: -TOTAL },
      ...acceptDriverDeltas(DRIVER, [FARE]),
      ...cancelBookingDeltas(
        { passengerId: RIDER_1, totalPrice: TOTAL, driverPayment: FARE, paymentMethod: "ewallet" },
        DRIVER,
      ),
    ];
    expect(balanceOf(moves, DRIVER)).toBe(0);
    expect(balanceOf(moves, RIDER_1)).toBe(0);
  });
});

describe("Admin wallet: the 5% app fee is a real ledger row (2026-12-02)", () => {
  const ADMIN = "admin-1";

  test("acceptFeeDeltas credits the admin one fee per member, skips zero fees", () => {
    expect(acceptFeeDeltas(ADMIN, [FEE, FEE])).toEqual([
      { userId: ADMIN, type: "app_fee", amount: FEE },
      { userId: ADMIN, type: "app_fee", amount: FEE },
    ]);
    expect(acceptFeeDeltas(ADMIN, [0, FEE])).toEqual([
      { userId: ADMIN, type: "app_fee", amount: FEE },
    ]);
    // No admin account yet: no fee rows at all (fee stays implicit).
    expect(acceptFeeDeltas(null, [FEE, FEE])).toEqual([]);
  });

  test("Kaung's example: 4,000 Ks fare, 2 passengers — each pays 2,100, driver gets 4,000, admin keeps 200", () => {
    // Fare 4,000 split over 2 full-route riders: 2,000 fare + 100 fee each.
    const fare = 2000;
    const fee = 100;
    const total = 2100;
    const moves: LedgerDelta[] = [
      { userId: RIDER_1, type: "ride_payment", amount: -total },
      { userId: RIDER_2, type: "ride_payment", amount: -total },
      { userId: DRIVER, type: "ride_earning", amount: fare },
      { userId: DRIVER, type: "ride_earning", amount: fare },
      ...acceptFeeDeltas(ADMIN, [fee, fee]),
    ];
    expect(balanceOf(moves, RIDER_1)).toBe(-total);
    expect(balanceOf(moves, RIDER_2)).toBe(-total);
    expect(balanceOf(moves, DRIVER)).toBe(4000);
    expect(balanceOf(moves, ADMIN)).toBe(200);
  });

  test("accept then free-cancel: driver and admin both return to 0", () => {
    const booking = {
      passengerId: RIDER_1,
      fareShare: FARE,
      appFee: FEE,
      totalPrice: TOTAL,
      driverPayment: FARE,
      paymentMethod: "ewallet",
    };
    const moves: LedgerDelta[] = [
      { userId: RIDER_1, type: "prepayment", amount: -TOTAL },
      ...acceptDriverDeltas(DRIVER, [FARE]),
      ...acceptFeeDeltas(ADMIN, [FEE]),
      ...cancelBookingDeltasForPolicy(booking, DRIVER, { kind: "free" }, "passenger", ADMIN),
    ];
    expect(balanceOf(moves, RIDER_1)).toBe(0);
    expect(balanceOf(moves, DRIVER)).toBe(0);
    expect(balanceOf(moves, ADMIN)).toBe(0);
  });

  test("fair-split reprice: the fee portion comes back from the admin wallet, not the driver", () => {
    // Worked example from money.ts: first rider 8,400 + 420 = 8,820;
    // after the second rider joins, fair split is 4,200 + 210 = 4,410.
    const split = splitRefund(8400, 420, 4200, 210);
    expect(split).toEqual({ refundTotal: 4410, farePortion: 4200, feePortion: 210 });
    const moves = fairSplitRefundDeltas(RIDER_1, DRIVER, split, false, ADMIN);
    expect(moves).toEqual([
      { userId: RIDER_1, type: "refund", amount: 4410 },
      { userId: DRIVER, type: "adjustment", amount: -4200 },
      { userId: ADMIN, type: "app_fee", amount: -210 },
    ]);
    // End to end: rider-1 paid 8,820, got 4,410 back, keeps a 4,410 ride;
    // the driver holds 4,200 and the admin holds 210.
    const ledger: LedgerDelta[] = [
      { userId: RIDER_1, type: "ride_payment", amount: -8820 },
      { userId: DRIVER, type: "ride_earning", amount: 8400 },
      { userId: ADMIN, type: "app_fee", amount: 420 },
      ...moves,
    ];
    expect(balanceOf(ledger, RIDER_1)).toBe(-4410);
    expect(balanceOf(ledger, DRIVER)).toBe(4200);
    expect(balanceOf(ledger, ADMIN)).toBe(210);
  });
});
