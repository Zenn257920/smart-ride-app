import type { GeocodeHit } from "@/features/maps/directions";

export type TripDraft = {
  start: GeocodeHit;
  end: GeocodeHit;
  departure: string;
  seats: number;
};

export function validPlace(value: unknown): value is GeocodeHit {
  const place = value as GeocodeHit | null;
  return (
    !!place &&
    typeof place.label === "string" &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng) &&
    Math.abs(place.lat) <= 90 &&
    Math.abs(place.lng) <= 180
  );
}

// Keep routes out of URLs and expire unfinished plans in the current tab.
export function saveTripDraft(key: "login" | "request", trip: TripDraft) {
  try {
    sessionStorage.setItem("sr-" + key, JSON.stringify({ ...trip, savedAt: Date.now() }));
  } catch {
    /* A blocked storage API should not prevent navigation. */
  }
}

export function readTripDraft(key: "login" | "request"): TripDraft | null {
  try {
    const trip = JSON.parse(sessionStorage.getItem("sr-" + key) || "null");
    if (
      !trip ||
      !validPlace(trip.start) ||
      !validPlace(trip.end) ||
      typeof trip.departure !== "string" ||
      !Number.isInteger(trip.seats) ||
      trip.seats < 1 ||
      trip.seats > 4 ||
      !(Date.now() - trip.savedAt < 30 * 60_000)
    )
      return null;
    return trip;
  } catch {
    return null;
  }
}
