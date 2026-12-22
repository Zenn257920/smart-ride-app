/**
 * POST /api/ride-requests/:id/accept — mirrors the old app's
 * acceptRideRequest (database.js 1848-1921). Driver only.
 *
 * Request status -> 'accepted' and an offered ride is created from it
 * (seats_total 4, seats_available = 4 - passenger count, price/distance
 * from the request coords). A confirmed booking is created for the creator
 * and every joiner with their request_passengers amounts
 * (payment_method 'ewallet', driverPayment = fare_share each), and the
 * creator + joiners are notified.
 *
 * Money (A1 fix): members already paid their prepayment when
 * creating/joining the request, so accept moves no passenger money —
 * but it DOES credit the driver fareShare per member ('ride_earning')
 * and the admin appFee per member ('app_fee' on the admin wallet,
 * see src/features/wallet/server/admin-wallet). Before this fix the driver was never
 * credited here while both cancel routes debited -driverPayment as if
 * paid, so cancelling an accepted-request ride drove the driver's
 * balance negative. Now the cancel paths reverse exactly what accept
 * credited (see src/features/wallet/ledger).
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  bookings,
  requestPassengers,
  rideRequests,
  rides,
} from "@/db/schema";
import { getSessionUser, jsonError, requireDriver, requireRole } from "@/server/api-helpers";
import { getAdminUserId } from "@/features/wallet/server/admin-wallet";
import { routeMatcher } from "@/features/matching/route-matcher";
import { serializeRideRequest } from "@/features/ride-requests/ride-request-privacy";
import { acceptDriverDeltas, acceptFeeDeltas } from "@/features/wallet/ledger";
import { notifyUser } from "@/features/notifications/server/notify";
import { addTransaction } from "@/features/wallet/server/wallet";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: requestId } = await params;
  const sessionUser = await getSessionUser();
  if (!sessionUser) return jsonError("Unauthorized", 401);

  // Driver only (role read from the DB row, never the session copy).
  const roleRow = await requireRole(sessionUser.id, "driver");
  if (!roleRow) {
    return jsonError("ယာဉ်မောင်း အကောင့်ဖြင့်သာ တောင်းဆိုမှု လက်ခံနိုင်ပါသည်။", 403);
  }

  const driver = await requireDriver(sessionUser.id);
  if (!driver) return jsonError("driver registration required", 403);

  const [rideRequest] = await db
    .select()
    .from(rideRequests)
    .where(eq(rideRequests.id, requestId))
    .limit(1);
  if (!rideRequest) return jsonError("Cannot find Ride Request", 404);
  if (rideRequest.status !== "open") {
    return jsonError("Already Accepted/Canceled this request", 409);
  }

  const members = await db
    .select()
    .from(requestPassengers)
    .where(
      and(
        eq(requestPassengers.requestId, requestId),
        eq(requestPassengers.status, "joined"),
      ),
    );
  if (members.length === 0) {
    return jsonError("This request has no passengers", 409);
  }

  const priced = routeMatcher.calculatePriceFromCoords(
    rideRequest.startLat,
    rideRequest.startLng,
    rideRequest.endLat,
    rideRequest.endLng,
  );
  const price = priced ? priced.price : 7500;
  const distanceKm = priced ? priced.distanceKm : 0;

  // GUARDED accept (Batch 5a follow-up to A3): the status transition is
  // conditional — only an 'open' request becomes 'accepted', and the
  // affected-row count decides. Two concurrent accepts both pass the
  // status check above, but only the first UPDATE matches a row; the
  // loser gets 0 rows and a 409, and creates no ride, no bookings, and
  // credits the driver nothing — so the driver can never be
  // double-credited for one request.
  const [accepted] = await db
    .update(rideRequests)
    .set({ status: "accepted" })
    .where(
      and(eq(rideRequests.id, requestId), eq(rideRequests.status, "open")),
    )
    .returning();
  if (!accepted) {
    return jsonError("Already Accepted/Canceled this request", 409);
  }

  const seatsAvailable = Math.max(0, 4 - members.length);
  const [ride] = await db
    .insert(rides)
    .values({
      driverId: sessionUser.id,
      startLabel: rideRequest.startLabel,
      startLat: rideRequest.startLat,
      startLng: rideRequest.startLng,
      endLabel: rideRequest.endLabel,
      endLat: rideRequest.endLat,
      endLng: rideRequest.endLng,
      departureTime: rideRequest.departureTime,
      seatsTotal: 4,
      seatsAvailable,
      carModel: driver.carModel,
      carPlate: driver.carPlate,
      price,
      distanceKm,
      status: seatsAvailable === 0 ? "full" : "open",
    })
    .returning();

  const createdBookings = [];
  for (const member of members) {
    const [booking] = await db
      .insert(bookings)
      .values({
        rideId: ride.id,
        passengerId: member.passengerId,
        seats: 1,
        fareShare: member.fareShare,
        appFee: member.appFee,
        totalPrice: member.totalPrice,
        driverPayment: member.fareShare,
        paymentMethod: "ewallet",
        status: "confirmed",
      })
      .returning();
    createdBookings.push(booking);
  }

  // A1: credit the driver the fare part of each member's prepaid amount.
  // The 5% app fee goes to the admin wallet at the same moment, so a
  // later cancel reverses exactly what accept credited for both.
  for (const delta of acceptDriverDeltas(
    sessionUser.id,
    createdBookings.map((b) => b.fareShare),
  )) {
    await addTransaction({
      userId: delta.userId,
      type: delta.type,
      amount: delta.amount,
      description: `ခရီးသည်ခ ${delta.amount.toLocaleString()} ကျပ် ရရှိ (ride request လက်ခံခြင်း)`,
      referenceId: ride.id,
    });
  }
  const adminId = await getAdminUserId();
  for (const delta of acceptFeeDeltas(
    adminId,
    createdBookings.map((b) => b.appFee),
  )) {
    await addTransaction({
      userId: delta.userId,
      type: delta.type,
      amount: delta.amount,
      description: `App အခွန် ${delta.amount.toLocaleString()} ကျပ် ရရှိ (ride request လက်ခံခြင်း)`,
      referenceId: ride.id,
    });
  }

  const driverName = sessionUser.name ?? "Driver";
  for (const member of members) {
    await notifyUser(
      member.passengerId,
      `${driverName} (${driver.carModel} - ${driver.carPlate}) accepted your "${rideRequest.startLabel} → ${rideRequest.endLabel}" ride request`,
      "accepted",
    );
  }

  // C2: the response goes to the driver who just accepted the request,
  // who may see the creator's phone.
  return NextResponse.json(
    {
      request: serializeRideRequest(
        { ...rideRequest, status: "accepted" as const },
        { isCreator: false, isMember: false, isAcceptedDriver: true },
      ),
      ride,
      bookings: createdBookings,
    },
    { status: 201 },
  );
}
