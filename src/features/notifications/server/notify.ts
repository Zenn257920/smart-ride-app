/** Insert one notification row for a user. Best-effort: never throws. */
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { sendPushToUser } from "./push";

export async function notifyUser(
  userId: string,
  message: string,
  type: string,
) {
  try {
    await db.insert(notifications).values({
      userId,
      message,
      type,
      read: false,
    });
  } catch {
    // Notifications must never break the operation they accompany.
  }
  // Web push mirrors the in-app notification. Fire-and-forget on
  // purpose: the push attempt must never delay or fail the request
  // that caused the notification. sendPushToUser itself never throws
  // and no-ops entirely until FIREBASE_SERVICE_ACCOUNT_JSON is set
  // in the environment (see src/features/notifications/server/push.ts).
  void sendPushToUser(userId, { title: "SharedRide", body: message });
}
