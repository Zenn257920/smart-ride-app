# Smart Ride codebase guide

Start with a URL. For example, `/driver/dashboard` maps to
[the driver page](../src/app/driver/dashboard/page.tsx). Its initial data comes
from [the dashboard API](../src/app/api/driver/dashboard/route.ts). The page
coordinates refreshes and tabs. The files in
[features/driver](../src/features/driver) handle earnings, attendance, trip
actions and location updates.

## Where a change belongs

| Task | Start here |
| --- | --- |
| Change who can access an endpoint | [Server access checks](../src/server/api-helpers.ts) and the corresponding API handler |
| Change sign-in, verification or roles | [Authentication](../src/features/auth) |
| Edit an admin review action | [Review controls](../src/features/admin/Reviews.tsx) and [admin API](../src/app/api/admin) |
| Change map tiles or geocoding | [Maps](../src/features/maps) |
| Change when trips match | [Thresholds](../src/features/matching/config.ts), [scoring](../src/features/matching/scoring.ts) and [request matching](../src/features/ride-requests/request-matching.ts) |
| Change how riders share a fare | [Pricing](../src/features/matching/pricing.ts) and [booking quotes](../src/features/matching/route-matcher.ts) |
| Change cancellation or refund rules | [Cancellation](../src/features/wallet/cancellation.ts) and [ledger calculations](../src/features/wallet/ledger.ts) |
| Change wallet top-ups | [Top-up dialog](../src/features/wallet/TopupDialog.tsx) and [payment validation](../src/features/wallet/payment-settings.ts) |
| Change notification delivery or refresh timing | [Notifications](../src/features/notifications) |
| Change the pickup, dropoff or time inputs | [Trip fields](../src/features/maps/LocationField.tsx) and [map selections](../src/features/maps/use-trip-locations.ts) |
| Change passenger or driver cards on My Rides | [Trip cards](../src/features/rides/TripCards.tsx) |
| Change the shared dialog background or placement | [Modal](../src/shared/layout/Modal.tsx) |
| Change the theme or global styles | [Stylesheet imports and theme](../src/app/globals.css) |
| Add translated text | [English](../src/shared/i18n/en.ts) and [Myanmar](../src/shared/i18n/my.ts) |

## Trace a direct booking

1. [BookRide](../src/features/rides/BookRide.tsx) calls [ride search](../src/app/api/rides/search/route.ts). Search and [booking](../src/app/api/rides/[id]/book/route.ts) use `priceNewBooking` so the quote and charge agree for the same passengers.
2. The booking handler checks the passenger role, duplicate bookings, balance and seat availability. The guarded database update reserves the requested seats. If booking fails before the record exists, the handler releases the seats.
3. [Repricing](../src/features/rides/server/reprice-bookings.ts) applies the original quote to earlier bookings in order. A lower cash price changes the booking. A lower wallet price also posts ledger changes and notifies the rider.
4. [Settlement](../src/features/rides/settlement.ts) determines which riders completed the trip or missed it. Test pricing, refund amounts and no-shows together when changing this flow.

## Trace a shared request

1. [The request page](../src/app/ride-requests/page.tsx) checks for existing offers before creating a request. Create, join and offer forms share [location input state](../src/features/maps/use-trip-locations.ts).
2. [The request API](../src/app/api/ride-requests/route.ts) handles creation and listing. Open requests use a 60-minute matching window. General ride search uses 120 minutes. Both compare direction and pickup and drop-off locations.
3. The [join handler](../src/app/api/ride-requests/[id]/join/route.ts) checks capacity, calculates shares and refunds any decrease. The [accept handler](../src/app/api/ride-requests/[id]/accept/route.ts) creates the ride and bookings, then releases prepaid funds.
4. [Expiry](../src/features/ride-requests/server/request-expiry.ts) runs when relevant endpoints are read. It refunds overdue open requests. Leaving a request keeps remaining members’ prepaid amounts fixed.

## Working conventions

- Keep pages and API handlers in `src/app/`. Keep reusable UI and data mapping with their feature. For example, booking and request creation both read ride search results with [ridesFromSearch](../src/features/rides/ride.ts).
- The [mobile app](../mobile/src/rides/) imports the matching, request pricing and Yangon place modules directly. Keep those modules platform independent.
- Use `@/` for imports across features and relative paths within a feature. TypeScript and Vitest resolve the alias to `src/`.
- Keep browser components away from `src/db/`, `src/server/` and feature `server/` modules. Put shared data shapes and pure calculations in client-safe modules. Type-only imports are erased at runtime.
- Keep page guards for navigation. Check the session and role again in API handlers before reading private data or changing state.
- The Neon HTTP client does not support interactive transactions. Preserve conditional updates, retry keys and compensating writes when moving database work.
- Keep stylesheet imports in cascade order. Add the same translation keys to both dictionaries and preserve interpolation variables such as `{amount}`.
- Run `npm run check`, then `npm run build`. Run them in sequence because the build replaces the generated files in `.next/types/`. To focus on a feature, run a command such as `npm test -- tests/pricing.test.ts tests/reprice-bookings.test.ts`. Several older tests inspect source paths directly. Update the relevant paths when moving files and prefer behavior tests for new coverage.
