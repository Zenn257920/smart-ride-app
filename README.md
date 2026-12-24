# Smart Ride — Shared Rides for Myanmar

Smart Ride lets passengers book a seat on a driver’s offer or create a shared
request for other passengers to join. The app splits fares by route overlap.

**Live:** [smart-ride-app-eight.vercel.app](https://smart-ride-app-eight.vercel.app)

## Android and iPhone

The [mobile app](mobile/README.md) contains native Android Studio and Xcode
projects backed by this Next.js API. It has its own dependencies and checks.
From `mobile/`, run `npm ci` and `npm run check`, then `npm run android` or
`npm run ios` on macOS. Use a staging API for test rides and payments.

## How shared requests work

1. A **passenger** requests a ride from A to B. The app prices the whole
   trip once — base fare plus a per-kilometre rate — and the passenger
   prepays their share into escrow.
2. Other passengers whose routes overlap can **join** the same trip. The
   fare is re-split by each rider's share of the route, and anyone whose
   share drops is refunded the difference automatically.
3. When a **driver** accepts, they receive the fare share. The additional
   5% app fee goes to the admin wallet.
4. If no driver accepts before departure, every rider is refunded in full.

## Features

- **Separate passenger and driver accounts** — one account, one role,
  chosen at sign-up; each role sees only its own flows
- **Route-matched ride sharing** with map-based pickup and drop-off points
- **Fair fare splitting** — the whole-trip price is divided by route share,
  never charged twice for the same road
- **Escrow wallet** with automatic refunds on cancellation, repricing, and
  no-driver expiry, plus a full transaction ledger
- **5% app fee** credited to the admin wallet when a driver is paid, and
  debited back on refunds
- **Push notifications** for ride events, delivered to the phone
- **Installable PWA** with offline-friendly static caching
- **English and Myanmar** language toggle
- Admin panel for app-fee reporting and oversight

## Finding your way around

Start with the [codebase guide](docs/architecture.md) for a walkthrough of booking,
request matching, driver tracking, and payments. For push notifications, see
[Firebase setup](docs/firebase-push.md). The [original project materials](docs/legacy/)
describe the earlier HTML and JavaScript version.

| Folder | Responsibility |
| --- | --- |
| `src/app/` | Next.js pages, layouts and API handlers |
| `src/app/styles/` | Stylesheets loaded in order by `src/app/globals.css` |
| `src/features/` | Feature components, hooks, models, business rules and services |
| `src/shared/` | Common HTTP helpers, formatting, language and layout |
| `src/server/` | Session and role checks, environment loading, rate limits and safe retries |
| `src/db/` and `drizzle/` | Database client, schema and migrations |
| `public/` | Public images, fonts, PWA manifest and service worker |
| `tests/` | Vitest suites |
| `scripts/` | Seeding, admin setup, migrations and smoke tests |

## Tech Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Database | Neon Postgres + Drizzle ORM |
| Authentication | Better Auth (email + password) |
| Maps | Leaflet with OpenStreetMap data |
| Validation | Zod on API routes |
| Notifications | Firebase Cloud Messaging |
| Tests | Vitest and jsdom |
| Hosting | Vercel |

## Getting Started

```bash
npm ci
# create .env.local with the variables below
npm run db:push     # apply the schema to a development database
npm run db:seed     # optional, requires DEMO_PASSWORD for demo accounts
npm run dev         # http://localhost:3000
```

### Environment variables

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `BETTER_AUTH_SECRET` | Session signing secret |
| `BETTER_AUTH_URL` | Canonical app URL |
| `SMTP_USER` / `SMTP_APP_PASSWORD` | Gmail SMTP for OTP and password resets. The `GMAIL_USER` / `GMAIL_APP_PASSWORD` aliases also work. |
| `DEMO_PASSWORD` | Optional password for demo accounts created by the seed script |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Credentials used by `npx tsx scripts/create-admin.ts` when provisioning an administrator |
| `NEXT_PUBLIC_CARTO_KEY` | Optional browser-visible key for the CARTO map provider |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Push notifications (service account) |

Never commit real values — `.env.local` is gitignored.

## Scripts

Run `npm run check` for local verification. The unit tests use mocks or in-memory data and do not require a live database. The production build loads the database and authentication configuration.

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm test` | Run the Vitest suite |
| `npm run typecheck` | Check types, including unused locals and parameters |
| `npm run check` | Run type checking, lint and tests in sequence |
| `npm run lint` | Lint the codebase |
| `npm run db:push` | Push the Drizzle schema to the database |
| `npm run db:seed` | Seed demo data |

## Payment rules

- A request holds each rider’s prepayment until a driver accepts. Expiry refunds the members.
- A direct wallet booking credits the driver and admin when the booking is confirmed.
- When another rider joins, a lower share triggers a refund. The driver returns the fare difference and the admin wallet returns the fee difference.
- The driver collects cash bookings in person. Cash creates no wallet entries.
- Completing a ride records attendance. It never pays the driver a second time.
