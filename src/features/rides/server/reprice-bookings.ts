import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import {
  fairSplitRefundDeltas,
  multiSeatAmounts,
  repricedBookingAmounts,
  splitRefund,
} from "@/features/wallet/ledger";
import { addTransaction } from "@/features/wallet/server/wallet";
import { notifyUser } from "@/features/notifications/server/notify";
import type { NewBookingPrice } from "@/features/matching/types";

interface RepricingInput {
  rideId: string;
  driverId: string;
  adminId: string | null;
  passengerName: string;
  confirmed: (typeof bookings.$inferSelect)[];
  priced: NewBookingPrice;
}

/** Apply the original quote in booking order. A cash price can drop without a wallet refund. */
export async function repriceBookings({
  rideId,
  driverId,
  adminId,
  passengerName,
  confirmed,
  priced,
}: RepricingInput) {
  const refunds: Array<{ passengerId: string; refund: number }> = [];
  if (priced.isFirstRider) return refunds;
  for (let i = 0; i < confirmed.length; i++) {
    const oldBooking = confirmed[i];
    const newBreakdown = priced.breakdowns[i];
    if (!newBreakdown) continue;
    const newAmounts = multiSeatAmounts(
      repricedBookingAmounts(newBreakdown),
      oldBooking.seats ?? 1,
    );
    const split = splitRefund(
      oldBooking.fareShare,
      oldBooking.appFee,
      newAmounts.fareShare,
      newAmounts.appFee,
    );
    if (split.refundTotal <= 0) continue;

    await db
      .update(bookings)
      .set(newAmounts)
      .where(eq(bookings.id, oldBooking.id));

    if (oldBooking.paymentMethod !== "cash") {
      for (const delta of fairSplitRefundDeltas(
        oldBooking.passengerId,
        driverId,
        split,
        false,
        adminId,
      )) {
        await addTransaction({
          userId: delta.userId,
          type: delta.type,
          amount: delta.amount,
          description:
            delta.type === "refund"
              ? `↩ ခရီးသည်အသစ် ပါဝင်လာ၍ ပြန်အမ်းငွေ ${split.refundTotal.toLocaleString()} ကျပ် (${oldBooking.totalPrice.toLocaleString()} → ${newAmounts.totalPrice.toLocaleString()})`
              : delta.type === "app_fee"
                ? `↩ ခရီးသည်အသစ် ပါဝင်လာ၍ App အခွန် ပြန်အမ်းငွေ ${split.feePortion.toLocaleString()} ကျပ်`
                : `↩ Since new Passenger Joined — ${split.farePortion.toLocaleString()} Kyats Refund`,
          referenceId: rideId,
        });
      }
      await notifyUser(
        oldBooking.passengerId,
        `${passengerName} joined your ride! Your cost ${oldBooking.totalPrice.toLocaleString()} → ${newAmounts.totalPrice.toLocaleString()} MMK, ${split.refundTotal.toLocaleString()} MMK refunded.`,
        "refund",
      );
      refunds.push({ passengerId: oldBooking.passengerId, refund: split.refundTotal });
    }
  }
  return refunds;
}
