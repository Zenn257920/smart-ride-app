import { routeMatcher } from "../../../src/features/matching/route-matcher";
import { isRequestFull } from "../../../src/features/ride-requests/request-matching";
import type { Booking, Journey, Ride, RideRequest } from "../models";

export type TripPlan = Journey & { departureTime: string };

export interface DriverOffer extends Ride {
  driverId: string;
  driverName: string;
  price: number;
  distanceKm?: number | null;
  routeCoordinates?: [number, number][] | null;
}

// Only send the selected journey to the API, never the listing or its members.
export function fullRoute(trip: TripPlan): TripPlan {
  const {
    startLabel,
    startLat,
    startLng,
    endLabel,
    endLat,
    endLng,
    departureTime,
  } = trip;
  return {
    startLabel,
    startLat,
    startLng,
    endLabel,
    endLat,
    endLng,
    departureTime,
  };
}

export function availableOffers(
  offers: DriverOffer[],
  bookings: Booking[],
  userId: string,
  now: number,
) {
  const booked = new Set(
    bookings.filter((b) => b.status === "confirmed").map((b) => b.ride?.id),
  );
  return offers.filter(
    (ride) =>
      ride.status === "open" &&
      ride.tripStatus === "scheduled" &&
      ride.seatsAvailable > 0 &&
      Date.parse(ride.departureTime) > now &&
      ride.driverId !== userId &&
      !booked.has(ride.id),
  );
}

export function joinableRequests(
  requests: RideRequest[],
  userId: string,
  now: number,
) {
  return requests.filter(
    (request) =>
      request.status === "open" &&
      Date.parse(request.departureTime) > now &&
      request.passengerId !== userId &&
      !isRequestFull(request.passengers.length) &&
      !request.passengers.some((p) => p.passengerId === userId),
  );
}

export type Fare = { min: number; max: number };

// The list reports occupied seats. The server splits by booking, and one
// booking can cover several seats. Quote all possible splits for this ride.
export function fullRouteFare(offer: DriverOffer): Fare {
  const occupied = offer.seatsTotal - offer.seatsAvailable;
  const route = fullRoute(offer);
  const prices: number[] = [];
  for (let count = occupied ? 1 : 0; count <= occupied; count++) {
    const { newRider } = routeMatcher.priceNewBooking({
      basePrice: offer.price,
      distanceKm: offer.distanceKm ?? undefined,
      ride: { ...route, routeCoordinates: offer.routeCoordinates },
      existingPassengers: Array.from({ length: count }, () => route),
      newRider: route,
    });
    prices.push(newRider.passengerPrice);
  }
  return { min: Math.min(...prices), max: Math.max(...prices) };
}
