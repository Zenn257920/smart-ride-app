import { describe, expect, it } from "vitest";
import { priceDriverOffers } from "../src/features/rides/driver-offers";

const ride = {
  id: "ride",
  driverId: "driver",
  driverName: "Driver",
  startLabel: "Hledan",
  endLabel: "Sule",
  startLat: 16.825,
  startLng: 96.13,
  endLat: 16.77,
  endLng: 96.15,
  distanceKm: null,
  routeCoordinates: null,
  seatsAvailable: 4,
  seatsTotal: 4,
  price: 10000,
};
const booking = { rideId: ride.id, passengerId: "first", seats: 1 };

describe("driver offers on the passenger website", () => {
  it("includes the full-route fare and fee without leaking coordinates or IDs", () => {
    const [result] = priceDriverOffers([ride], [], "viewer");
    expect(result).toMatchObject({
      startLabel: "Hledan", endLabel: "Sule", seatsAvailable: 4,
      driverName: "Driver", fareShare: 10000, appFee: 500, totalPrice: 10500,
    });
    expect(result).not.toHaveProperty("driverId");
    expect(result).not.toHaveProperty("routeCoordinates");
    expect(result).not.toHaveProperty("startLat");
  });

  it("counts seats for capacity and bookings for the price", () => {
    const [one] = priceDriverOffers([ride], [booking], "viewer");
    const [two] = priceDriverOffers([ride], [{ ...booking, seats: 2 }], "viewer");
    expect(two.seatsAvailable).toBe(2);
    expect(two.totalPrice).toBe(one.totalPrice);
    expect(two.totalPrice).toBeLessThan(10500);
    expect(two.fareShare + two.appFee).toBe(two.totalPrice);
  });

  it("excludes own offers, duplicate bookings and rides with no space", () => {
    expect(priceDriverOffers([ride], [], ride.driverId)).toEqual([]);
    expect(priceDriverOffers([ride], [booking], booking.passengerId)).toEqual([]);
    expect(priceDriverOffers([ride], [{ ...booking, seats: 4 }], "viewer")).toEqual([]);
    expect(priceDriverOffers([{ ...ride, seatsAvailable: 0 }], [], "viewer")).toEqual([]);
  });
});
