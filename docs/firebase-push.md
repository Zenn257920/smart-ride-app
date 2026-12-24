# Firebase Push Setup — Smart Ride (created 2026-12-02)

Firebase project for Smart Ride web push (FCM). Created via the Firebase
console signed in as kkaunghtetzanthar@gmail.com. Google Analytics NOT
enabled. Web app "SharedRide Web" registered, Firebase Hosting NOT set up.

- Project name: Smart Ride
- Project ID: smart-ride-91736
- Project number: 16763666539
- Console: https://console.firebase.google.com/project/smart-ride-91736/overview
- Web app ID: 1:16763666539:web:55b0eaf0b6efefa64ef12e

## Web firebaseConfig (public client config — safe to embed in client code)

```js
const firebaseConfig = {
  apiKey: "AIzaSyAVvTqhmplaY7WL6hBEt0qSLzymNRRxhl8",
  authDomain: "smart-ride-91736.firebaseapp.com",
  projectId: "smart-ride-91736",
  storageBucket: "smart-ride-91736.firebasestorage.app",
  messagingSenderId: "16763666539",
  appId: "1:16763666539:web:55b0eaf0b6efefa64ef12e"
};
```

## Web Push certificates (Cloud Messaging → Web configuration)

- Public VAPID key (generated 2026-12-02):
  `BIj0PP69kQhiuJbXKOT8ICWR3vDreELzEfWZE2LBNiM7ORSq9Lvqz8HKlYuTXS1BRCag3CoLO7sPKGPo3LM5nw4`

## Still to do (needs Kaung, NOT done yet)

- **Service account key: NOT created.** Kaung must create it himself in the
  Firebase console (Project settings → Service accounts → Generate new
  private key) and add it to the Vercel smart-ride-app env as
  `FIREBASE_SERVICE_ACCOUNT_JSON` (Production). It must NEVER be pasted in
  chat or committed to the repo. Server push sending stays a no-op until
  that env var is present.
- **`push_tokens` table: NOT in the live DB yet.** The schema is in the
  code (`src/db/schema.ts`, `push_tokens`) but the table was deliberately
  NOT applied — the local `.env.local` DATABASE_URL points at the live
  production Neon DB, and there is no separate local dev DB. Apply it
  when this code is deployed: `npm run db:push` (drizzle-kit push, uses
  the DATABASE_URL from `.env.local`). Until the table exists, POST
  /api/push/token 500s and the enable button shows its error state;
  in-app notifications keep working normally.
- Sign-in note: Google 2-Step needed several attempts; the 6-digit
  authenticator code was rejected ("wrong number of digits") — the page
  wants the 10-digit Google app security code (phone Settings → Google →
  Manage your Google Account → Security → Security code), for the
  kkaunghtetzanthar@gmail.com account specifically. Passkey setup skipped.

## Code built 2026-12-02 (not pushed — local only)

- `src/features/notifications/push-client.ts` — browser FCM: permission request, token
  via `getToken` (VAPID key, explicit `/sw.js` registration), POST to
  /api/push/token; foreground `onMessage` reloads the bell list.
- `src/features/notifications/PushEnableButton.tsx` — "Enable push notifications"
  in the notifications bell dropdown footer (EN/မြန်မာ strings in
  `src/shared/i18n/en.ts` and `src/shared/i18n/my.ts` as `push.*`).
- `src/app/api/push/token/route.ts` — POST upsert / DELETE one token,
  signed-in user only (401 without a session).
- `src/db/schema.ts` — new `push_tokens` table (userId → user.id
  ON DELETE CASCADE, token unique).
- `src/features/notifications/server/push.ts` — `sendPushToUser(userId, {title, body})` via
  firebase-admin, initialized lazily from `FIREBASE_SERVICE_ACCOUNT_JSON`;
  no-ops silently when the env var is absent; data-only messages;
  deletes tokens FCM reports as invalid.
- `src/features/notifications/server/notify.ts` — every in-app notification also attempts a push
  (fire-and-forget, never blocks or breaks the caller).
- `public/sw.js` — FCM background handling MERGED into the existing PWA
  worker (no separate firebase-messaging-sw.js: two workers cannot
  control the same scope). Background messages render the notification
  with the app icon; tapping it opens /my-rides. PWA static-asset
  caching is unchanged.

## How to test on a phone (after deploy + table + service key)

1. Log in, open the notifications bell, tap "Enable push notifications",
   allow the browser prompt. The footer should change to
   "Push notifications on".
2. From another account, trigger a notification to this user (e.g. book
   their ride / accept their request). With the app closed, a system
   notification should appear; tapping it opens /my-rides.

## Existing PWA service worker

`public/sw.js` already exists (static-assets-only cache, registered by
`ServiceWorkerRegister`). FCM background handling must reuse or merge with
it — two service workers cannot both control the same scope.
`public/firebase-messaging-sw.js` is the standard FCM file; decide in the
push build whether to merge background handling into `sw.js` (preferred)
or register the FCM SW separately.
