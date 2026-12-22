/**
 * Minimal service worker for the SharedRide PWA (2026-12-02).
 *
 * Installability needs a worker with a fetch handler; this one stays
 * deliberately boring so it can never serve a stale app:
 *
 * - Same-origin static assets (/_next/static/*, /icon-*.png, /logo.png,
 *   /fonts/*) are cached on first fetch and served cache-first.
 * - Everything else — pages, API routes, navigations — always goes to
 *   the network and is never cached. A new deploy is therefore live
 *   the moment it is deployed; no versioned cache to bust.
 * - skipWaiting + clients.claim so an updated worker takes over
 *   without the user having to close every tab.
 *
 * Push notifications ARE handled here (merged 2026-12-02): Firebase
 * Cloud Messaging background messages are received by this same
 * worker. Two workers cannot control the same scope, so there is
 * deliberately NO separate firebase-messaging-sw.js — this file is
 * the one worker, and it both caches static assets and shows
 * background pushes. The Firebase web config below is the PUBLIC
 * client config (project smart-ride-91736) — safe to embed; keep it
 * in sync with src/features/notifications/push-client.ts (FIREBASE_CONFIG).
 */
const STATIC_CACHE = "sharedride-static-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/fonts/") ||
    ["/logo.png", "/brand.svg", "/avatar.svg", "/yangon.svg", "/yangon-route.svg"].includes(url.pathname) ||
    url.pathname.startsWith("/icon-") ||
    url.pathname === "/manifest.webmanifest"
  );
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (!isStaticAsset(url)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const res = await fetch(event.request);
      if (res && res.ok) cache.put(event.request, res.clone());
      return res;
    })(),
  );
});

// --- Firebase Cloud Messaging: background push ---------------------------
// Data-only messages (see src/features/notifications/server/push.ts): the server sends only
// { title, body } in `data`, and this handler renders the notification
// itself. A `notification` payload would be shown twice (once by FCM,
// once by this handler), so the server never sends one.
try {
  importScripts(
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js",
  );
  firebase.initializeApp({
    apiKey: "AIzaSyAVvTqhmplaY7WL6hBEt0qSLzymNRRxhl8",
    authDomain: "smart-ride-91736.firebaseapp.com",
    projectId: "smart-ride-91736",
    storageBucket: "smart-ride-91736.firebasestorage.app",
    messagingSenderId: "16763666539",
    appId: "1:16763666539:web:55b0eaf0b6efefa64ef12e",
  });
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = data.title || "SharedRide";
    const body = data.body || "";
    return self.registration.showNotification(title, {
      body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: "/my-rides" },
    });
  });
} catch {
  // Push unavailable (e.g. the gstatic CDN is blocked) — the PWA
  // cache above still works; only background pushes are lost.
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url =
    (event.notification.data && event.notification.data.url) || "/my-rides";
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const win of wins) {
        if ("focus" in win) {
          win.navigate(url);
          return win.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })(),
  );
});
