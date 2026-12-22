/**
 * Server-side Firebase Cloud Messaging (web push) for SharedRide.
 *
 * Sending is best-effort and NEVER throws: callers (notifyUser) must
 * never break when push is unavailable, misconfigured, or the table
 * is missing. Every failure path below is swallowed on purpose.
 *
 * The Admin SDK is initialized LAZILY from the
 * FIREBASE_SERVICE_ACCOUNT_JSON env var (the whole service-account
 * JSON as one string). Until Kaung creates the key in the Firebase
 * console and adds it to the Vercel smart-ride-app env, every send
 * is a silent no-op. No service-account file is ever read and no
 * secret is ever written to any file.
 *
 * Messages are DATA-ONLY ({ title, body } in `data`): the merged
 * service worker (public/sw.js) renders the notification itself, so
 * a `notification` payload here would show it twice.
 */
import { eq, inArray } from "drizzle-orm";
import {
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { db } from "@/db";
import { pushTokens } from "@/db/schema";

export type PushPayload = { title: string; body: string };

// Tokens FCM reports as dead: the browser unregistered, the app was
// removed, or the token rotated. Delete them so the table doesn't
// accumulate undeliverable rows.
const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

let adminApp: App | null = null;
let initAttempted = false;

/** The initialized Admin app, or null when push is not configured. */
function getAdminApp(): App | null {
  if (initAttempted) return adminApp;
  initAttempted = true;
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) return null;
    const serviceAccount = JSON.parse(raw) as Record<string, unknown>;
    if (
      typeof serviceAccount.project_id !== "string" ||
      typeof serviceAccount.private_key !== "string" ||
      typeof serviceAccount.client_email !== "string"
    ) {
      return null;
    }
    // Reuse an already-initialized default app (tests / warm server).
    adminApp =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            credential: cert(serviceAccount as ServiceAccount),
          });
    return adminApp;
  } catch {
    return null;
  }
}

/**
 * Push { title, body } to every browser/device that registered an FCM
 * token for this user. Resolves even when nothing was sent (no admin
 * key, no tokens, FCM error, missing table) — never rejects.
 */
export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
): Promise<void> {
  try {
    const app = getAdminApp();
    if (!app) return;
    const rows = await db
      .select({ token: pushTokens.token })
      .from(pushTokens)
      .where(eq(pushTokens.userId, userId));
    if (rows.length === 0) return;
    const tokens = rows.map((r) => r.token);
    const res = await getMessaging(app).sendEachForMulticast({
      tokens,
      data: { title: payload.title, body: payload.body },
    });
    const stale = res.responses
      .map((r, i) =>
        !r.success && r.error && INVALID_TOKEN_CODES.has(r.error.code)
          ? tokens[i]
          : null,
      )
      .filter((t): t is string => t !== null);
    if (stale.length > 0) {
      await db.delete(pushTokens).where(inArray(pushTokens.token, stale));
    }
  } catch {
    // Push must never break the operation it accompanies.
  }
}
