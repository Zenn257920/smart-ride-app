# Smart Ride — Shared Rides for Myanmar

A carpooling web app that matches passengers travelling in the same
direction into one shared ride, splits the fare fairly by route share, and
holds payment in escrow until a driver accepts.

**Live:** [smart-ride-app-eight.vercel.app](https://smart-ride-app-eight.vercel.app)

## How It Works

1. A **passenger** requests a ride from A to B. The app prices the whole
   trip once — base fare plus a per-kilometre rate — and the passenger
   prepays their share into escrow.
2. Other passengers whose routes overlap can **join** the same trip. The
   fare is re-split by each rider's share of the route, and anyone whose
   share drops is refunded the difference automatically.
3. A **driver** accepts the trip and is credited the fare, minus a 5% app
   fee that goes to the admin wallet.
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

## Tech Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Database | Neon Postgres + Drizzle ORM |
| Authentication | Better Auth (email + password) |
| Maps | Leaflet with OpenStreetMap data |
| Validation | Zod on API routes |
| Notifications | Firebase Cloud Messaging |
| Tests | Vitest (pricing and fare-split logic) |
| Hosting | Vercel |

## Getting Started

```bash
npm install
# create .env.local with the variables below
npm run db:push     # create the tables
npm run db:seed     # seed demo users, drivers, rides, and bookings
npm run dev         # http://localhost:3000
```

### Environment variables

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `BETTER_AUTH_SECRET` | Session signing secret |
| `BETTER_AUTH_URL` | Canonical app URL |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | Password-reset email (Gmail SMTP) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Push notifications (service account) |

Never commit real values — `.env.local` is gitignored.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run test` | Run the Vitest suite |
| `npm run lint` | Lint the codebase |
| `npm run db:push` | Push the Drizzle schema to the database |
| `npm run db:seed` | Seed demo data |

## Money Rules

- Joining or creating a ride **prepays into escrow** immediately.
- The driver is credited **only when they accept** the trip.
- When a new rider joins and the split changes, members whose share drops
  are refunded; nobody is charged extra when a share rises.
- No driver by departure time means a **full refund** to every rider.
- Cash rides are settled in cash and carry no app fee.
