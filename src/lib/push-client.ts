/**
 * Client-side Firebase Cloud Messaging (web push) for SharedRide.
 *
 * Flow: the user taps "Enable push notifications" -> the browser asks
 * for notification permission -> Firebase gives this browser an FCM
 * token -> the token is POSTed to /api/push/token so the server can
 * push to this device. Tokens are per browser/device, not per login:
 * the same account on two phones has two tokens.
 *
 * The firebaseConfig below is the PUBLIC web config from
 * FIREBASE_PUSH_SETUP.md (project smart-ride-91736). It is safe to
 * embed in client code by design — it only identifies the project.
 * The VAPID public key is likewise public. Neither is a secret.
 *
 * firebase/messaging is imported dynamically (browser only) so this
 * module never touches the server bundle.
 */
import { apiFetch } from "@/lib/api";

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAVvTqhmplaY7WL6hBEt0qSLzymNRRxhl8",
  authDomain: "smart-ride-91736.firebaseapp.com",
  projectId: "smart-ride-91736",
  storageBucket: "smart-ride-91736.firebasestorage.app",
  messagingSenderId: "16763666539",
  appId: "1:16763666539:web:55b0eaf0b6efefa64ef12e",
} as const;

export const FCM_VAPID_KEY =
  "BIj0PP69kQhiuJbXKOT8ICWR3vDreELzEfWZE2LBNiM7ORSq9Lvqz8HKlYuTXS1BRCag3CoLO7sPKGPo3LM5nw4";

export type PushStatus =
  | "unsupported"
  | "default"
  | "enabling"
  | "enabled"
  | "denied"
  | "error";

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "serviceWorker" in navigator &&
    "Notification" in window &&
    "PushManager" in window
  );
}

let messagingPromise: Promise<import("firebase/messaging").Messaging> | null =
  null;

async function getMessaging() {
  if (!messagingPromise) {
    messagingPromise = (async () => {
      const { initializeApp, getApps } = await import("firebase/app");
      const app = getApps().length
        ? getApps()[0]
        : initializeApp(FIREBASE_CONFIG);
      const { getMessaging } = await import("firebase/messaging");
      return getMessaging(app);
    })();
  }
  return messagingPromise;
}

function timeout(ms: number): Promise<never> {
  return new Promise((_, reject) =>
    setTimeout(() => reject(new Error("service worker timeout")), ms),
  );
}

async function registerToken(): Promise<boolean> {
  try {
    const messaging = await getMessaging();
    const { getToken } = await import("firebase/messaging");
    // The PWA worker (/sw.js, merged FCM handling) must be the
    // registration that receives pushes — pass it explicitly so FCM
    // doesn't look for a separate firebase-messaging-sw.js.
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      timeout(8000),
    ]);
    const token = await getToken(messaging, {
      vapidKey: FCM_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return false;
    await apiFetch("/api/push/token", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    return true;
  } catch {
    return false;
  }
}

/** Silent best-effort registration (permission already granted). */
export async function ensurePushToken(): Promise<boolean> {
  if (!isPushSupported()) return false;
  if (Notification.permission !== "granted") return false;
  return registerToken();
}

/** Ask for permission, then register the token. Returns the outcome. */
export async function requestPushPermission(): Promise<PushStatus> {
  if (!isPushSupported()) return "unsupported";
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return "denied";
    return (await registerToken()) ? "enabled" : "error";
  } catch {
    return "error";
  }
}

/**
 * Listen for foreground messages (app open on screen — FCM does not
 * show a notification by itself there). Returns an unsubscribe
 * function. The caller decides what to do (the bell reloads its list).
 */
export function onForegroundPush(callback: () => void): () => void {
  let cancelled = false;
  let unsubscribe: (() => void) | undefined;
  getMessaging()
    .then(async (messaging) => {
      if (cancelled) return;
      const { onMessage } = await import("firebase/messaging");
      unsubscribe = onMessage(messaging, () => callback());
    })
    .catch(() => {
      /* foreground push is optional */
    });
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}
