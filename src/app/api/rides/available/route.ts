import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { bookings, rides, user } from "@/db/schema";
import { priceDriverOffers } from "@/features/rides/driver-offers";
import { getSessionUser, jsonError } from "@/server/api-helpers";

/** Upcoming full-route offers for the signed-in passenger, before a search. */
export async function GET() {
  const viewer = await getSessionUser();
  if (!viewer) return jsonError("Unauthorized", 401);

  const offers = await db
    .select({
      id: rides.id,
      driverId: rides.driverId,
      driverName: user.name,
      carModel: rides.carModel,
      startLabel: rides.startLabel,
      endLabel: rides.endLabel,
      departureTime: rides.departureTime,
      seatsTotal: rides.seatsTotal,
      seatsAvailable: rides.seatsAvailable,
      price: rides.price,
      distanceKm: rides.distanceKm,
      startLat: rides.startLat,
      startLng: rides.startLng,
      endLat: rides.endLat,
      endLng: rides.endLng,
      routeCoordinates: rides.routeCoordinates,
    })
    .from(rides)
    .innerJoin(user, eq(user.id, rides.driverId))
    .where(and(
      eq(rides.status, "open"),
      eq(rides.tripStatus, "scheduled"),
      gt(rides.seatsAvailable, 0),
      gt(rides.departureTime, new Date()),
    ))
    .orderBy(asc(rides.departureTime));

  const confirmed = offers.length ? await db
    .select({ rideId: bookings.rideId, passengerId: bookings.passengerId, seats: bookings.seats })
    .from(bookings)
    .where(and(
      inArray(bookings.rideId, offers.map((offer) => offer.id)),
      eq(bookings.status, "confirmed"),
    )) : [];

  return NextResponse.json({ rides: priceDriverOffers(offers, confirmed, viewer.id) });
}
