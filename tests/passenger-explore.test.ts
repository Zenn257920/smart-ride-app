import { describe, expect, it } from "vitest";
import type { Booking, RideRequest } from "../mobile/src/models";
import {
  availableOffers,
  fullRoute,
  fullRouteFare,
  joinableRequests,
  type DriverOffer,
} from "../mobile/src/rides/browse";
import { routeMatcher } from "../src/features/matching/route-matcher";

const now = Date.parse("2027-01-01T00:00:00Z");
const trip = {
  startLabel: "Hledan",
  startLat: 16.825,
  startLng: 96.13,
  endLabel: "Sule",
  endLat: 16.77,
  endLng: 96.15,
  departureTime: "2027-01-01T01:00:00Z",
};
const offer: DriverOffer = {
  ...trip,
  id: "ride",
  driverId: "driver",
  driverName: "Driver",
  status: "open",
  tripStatus: "scheduled",
  seatsTotal: 4,
  seatsAvailable: 4,
  carModel: "Sedan",
  carPlate: "ABC",
  price: 10000,
};
const member = (passengerId: string) => ({ ...trip, passengerId, paidAmount: 10000 });
const group: RideRequest = {
  ...trip,
  id: "group",
  passengerId: "creator",
  passengers: [member("creator")],
  status: "open",
  estimatedPrice: 10000,
};

describe("Passenger Explore", () => {
  it("only lists upcoming, open, scheduled rides with seats", () => {
    const rides = [
      offer,
      { ...offer, status: "cancelled" },
      { ...offer, tripStatus: "started" },
      { ...offer, seatsAvailable: 0 },
      { ...offer, departureTime: new Date(now).toISOString() },
      { ...offer, driverId: "me" },
    ];
    expect(availableOffers(rides, [], "me", now)).toEqual([offer]);
  });

  it("hides confirmed rides and allows rebooking after cancellation", () => {
    const booking: Booking = {
      id: "booking", status: "confirmed", ride: offer, seats: 1,
      paymentMethod: "cash", totalPrice: 10500,
    };
    expect(availableOffers([offer], [booking], "me", now)).toEqual([]);
    expect(availableOffers([offer], [{ ...booking, status: "cancelled" }], "me", now)).toEqual([offer]);
  });

  it("excludes own, joined, closed, expired and full requests", () => {
    const groups = [
      group,
      { ...group, passengerId: "me" },
      { ...group, passengers: [...group.passengers, member("me")] },
      { ...group, status: "accepted" },
      { ...group, departureTime: new Date(now).toISOString() },
      { ...group, passengers: ["a","b","c","d"].map(member) },
    ];
    expect(joinableRequests(groups, "me", now)).toEqual([group]);
  });

  it("uses the listed route without forwarding driver or passenger details", () => {
    expect(fullRoute(offer)).toEqual(trip);
    expect(fullRoute(group)).toEqual(trip);
  });

  it("includes the first rider fee and covers both ways two seats could be booked", () => {
    expect(fullRouteFare(offer)).toEqual({ min: 10500, max: 10500 });
    const price = (count: number) => routeMatcher.priceNewBooking({
      basePrice: offer.price, ride: trip, newRider: trip,
      existingPassengers: Array.from({ length: count }, () => trip),
    }).newRider.passengerPrice;
    expect(fullRouteFare({ ...offer, seatsAvailable: 2 })).toEqual({
      min: price(2), max: price(1),
    });
  });
});
