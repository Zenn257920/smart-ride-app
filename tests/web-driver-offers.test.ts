import { describe, expect, it } from "vitest";
import { rideDriverId, ridesFromSearch } from "@/features/rides/ride";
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

describe("ride search results", () => {
  it("uses the passenger quote and keeps the ride details when a field is missing", () => {
    const results = ridesFromSearch({
      requestMatches: [{ id: "a-request" }],
      matches: [{
        ride: { ...ride, carModel: "Sedan", distanceKm: 8 },
        driverName: "May", seatsAvailable: 0, passengerDistanceKm: 5,
        fareShare: 6000, appCommissionPerPassenger: 300, discountedPrice: 6300,
      }],
    });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: ride.id, carModel: "Sedan", driverName: "May", seatsAvailable: 0,
      fareShare: 6000, appFee: 300, totalPrice: 6300, distanceKm: 5,
    });
    expect(rideDriverId(results[0])).toBe(ride.driverId);
  });

  it("accepts flat matches and both driver ID formats used by bookings", () => {
    const [result] = ridesFromSearch([{ id: "flat", driver_id: "d", discountedPrice: 4200 }]);
    expect(result).toMatchObject({ id: "flat", totalPrice: 4200 });
    expect(rideDriverId(result)).toBe("d");
    expect(rideDriverId({ id: "nested", driver: { id: "d" } })).toBe("d");
    expect(rideDriverId(undefined)).toBeUndefined();
    expect(ridesFromSearch({ requestMatches: [{}] })).toEqual([]);
  });
});
