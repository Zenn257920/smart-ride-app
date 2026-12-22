import { routeMatcher } from "../matching/route-matcher";

interface Offer {
  id: string;
  driverId: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  distanceKm: number | null;
  routeCoordinates: unknown;
  price: number;
  seatsAvailable: number;
  seatsTotal: number;
}

interface Reservation {
  rideId: string;
  passengerId: string;
  seats: number;
}

/** Split the fare by confirmed booking, while counting occupied seats separately. */
export function priceDriverOffers<T extends Offer>(
  offers: T[],
  confirmed: Reservation[],
  viewerId: string,
) {
  const byRide = new Map<string, Reservation[]>();
  for (const booking of confirmed) {
    const list = byRide.get(booking.rideId) ?? [];
    list.push(booking);
    byRide.set(booking.rideId, list);
  }

  return offers.flatMap((offer) => {
    const bookings = byRide.get(offer.id) ?? [];
    const occupied = bookings.reduce((sum, booking) => sum + booking.seats, 0);
    const seatsAvailable = Math.min(offer.seatsAvailable, offer.seatsTotal - occupied);
    const { startLat, startLng, endLat, endLng, routeCoordinates, driverId, ...summary } = offer;
    if (seatsAvailable < 1 || viewerId === driverId ||
        bookings.some((b) => b.passengerId === viewerId)) return [];

    const route = { startLat, startLng, endLat, endLng };
    const { newRider } = routeMatcher.priceNewBooking({
      basePrice: offer.price,
      distanceKm: offer.distanceKm ?? undefined,
      ride: { ...route, routeCoordinates: routeCoordinates as [number, number][] | null },
      existingPassengers: bookings.map((b) => ({ ...route, passengerId: b.passengerId })),
      newRider: { ...route, passengerId: viewerId },
    });
    return [{
      ...summary,
      seatsAvailable,
      fareShare: newRider.fareShare,
      appFee: newRider.appCommissionPerPassenger,
      totalPrice: newRider.passengerPrice,
    }];
  });
}
