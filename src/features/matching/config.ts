/** Base fare added to every distance price (MMK). */
export const BASE_FARE = 1500;
/** Per-kilometre rate (MMK). */
export const RATE_PER_KM = 500;
/** Fallback ride price when a ride has no price set (MMK). */
export const DEFAULT_PRICE = 7500;
/** App tax / commission rate applied on top of the fare share (5%). */
export const APP_TAX_RATE = 0.05;
/** App commission rate (5%). Kept separate from APP_TAX_RATE as in the original. */
export const APP_COMMISSION_RATE = 0.05;
/** Driver bonus rate (0 — no bonus in v1). */
export const DRIVER_BONUS_RATE = 0;
/** Max distance from the driver's straight-line corridor for a pickup (km). */
export const PICKUP_THRESHOLD_KM = 2.0;
/** Max distance from the driver's straight-line corridor for a dropoff (km). */
export const DROPOFF_THRESHOLD_KM = 2.5;
/** Max bearing difference between passenger and driver direction (degrees). */
export const BEARING_MAX_DIFF_DEG = 65;
/** Max departure-time difference for a match (minutes). */
export const TIME_WINDOW_MINUTES = 120;
/** Max distance from the driver's polyline route for a pickup (km). */
export const POLYLINE_PICKUP_THRESHOLD_KM = 2.0;
/** Max distance from the driver's polyline route for a dropoff (km). */
export const POLYLINE_DROPOFF_THRESHOLD_KM = 2.0;
