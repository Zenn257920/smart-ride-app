import { beforeEach, expect, test, vi } from "vitest";
import { repriceBookings } from "@/features/rides/server/reprice-bookings";
import { routeMatcher } from "@/features/matching/route-matcher";

const { updateAmounts, postTransaction, notify } = vi.hoisted(() => ({
  updateAmounts: vi.fn(() => ({ where: vi.fn() })),
  postTransaction: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("@/db", () => ({ db: { update: () => ({ set: updateAmounts }) } }));
vi.mock("@/features/wallet/server/wallet", () => ({ addTransaction: postTransaction }));
vi.mock("@/features/notifications/server/notify", () => ({ notifyUser: notify }));

const ride = { startLat: 16.8, startLng: 96.1, endLat: 16.9, endLng: 96.2 };
const booking = {
  id: "booking",
  rideId: "ride",
  passengerId: "passenger",
  seats: 2,
  fareShare: 12000,
  appFee: 600,
  totalPrice: 12600,
  driverPayment: 12000,
  status: "confirmed",
  createdAt: new Date(0),
};

function reprice(paymentMethod: "ewallet" | "cash", basePrice = 6000) {
  const priced = routeMatcher.priceNewBooking({
    ride,
    basePrice,
    existingPassengers: [ride],
    newRider: ride,
  });
  return repriceBookings({
    rideId: booking.rideId,
    driverId: "driver",
    adminId: "admin",
    passengerName: "New passenger",
    confirmed: [{ ...booking, paymentMethod }],
    priced,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

test("a two-seat wallet booking refunds the fare and fee to their original accounts", async () => {
  expect(await reprice("ewallet")).toEqual([{ passengerId: "passenger", refund: 6300 }]);
  expect(updateAmounts).toHaveBeenCalledWith({
    fareShare: 6000, driverPayment: 6000, appFee: 300, totalPrice: 6300,
  });
  expect(postTransaction.mock.calls.map(([row]) => [row.userId, row.amount])).toEqual([
    ["passenger", 6300],
    ["driver", -6000],
    ["admin", -300],
  ]);
  expect(notify).toHaveBeenCalledExactlyOnceWith("passenger", expect.any(String), "refund");
});

test("a cash booking gets the lower price without a wallet refund", async () => {
  expect(await reprice("cash")).toEqual([]);
  expect(updateAmounts).toHaveBeenCalledWith(expect.objectContaining({ totalPrice: 6300 }));
  expect(postTransaction).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
});

test("an unchanged price leaves the booking and wallet untouched", async () => {
  expect(await reprice("ewallet", 12000)).toEqual([]);
  expect(updateAmounts).not.toHaveBeenCalled();
  expect(postTransaction).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
});
