import {
  BEARING_MAX_DIFF_DEG,
  DROPOFF_THRESHOLD_KM,
  PICKUP_THRESHOLD_KM,
  POLYLINE_DROPOFF_THRESHOLD_KM,
  POLYLINE_PICKUP_THRESHOLD_KM,
  TIME_WINDOW_MINUTES,
} from "./config";
import { bearing, bearingDifference, calculateDistance, pointToPolyline, pointToSegment } from "./geometry";
import type { CorridorMatch, LocatedTrip, RideCoords } from "./types";

function hasCoordinates(trip: RideCoords): trip is LocatedTrip {
  return trip.startLat != null && trip.startLng != null && trip.endLat != null && trip.endLng != null;
}

function direction(trip: LocatedTrip) {
  return bearing(trip.startLat, trip.startLng, trip.endLat, trip.endLng);
}

export function isOnDriverCorridor(passenger: RideCoords, driver: RideCoords): CorridorMatch | null {
  if (!hasCoordinates(driver) || !hasCoordinates(passenger)) return null;
  const bearingDiff = bearingDifference(direction(driver), direction(passenger));
  if (bearingDiff > BEARING_MAX_DIFF_DEG) return null;

  const pickup = pointToSegment(
    passenger.startLng, passenger.startLat,
    driver.startLng, driver.startLat, driver.endLng, driver.endLat,
  );
  if (pickup.distance > PICKUP_THRESHOLD_KM) return null;

  const dropoff = pointToSegment(
    passenger.endLng, passenger.endLat,
    driver.startLng, driver.startLat, driver.endLng, driver.endLat,
  );
  if (dropoff.distance > DROPOFF_THRESHOLD_KM || pickup.t >= dropoff.t) return null;

  return {
    bearingDiff,
    pickupDist: pickup.distance,
    dropoffDist: dropoff.distance,
    pickupT: pickup.t,
    dropoffT: dropoff.t,
  };
}

export function isOnDriverRoute(passenger: RideCoords, driver: RideCoords): CorridorMatch | null {
  const route = driver.routeCoordinates;
  if (!route || route.length < 2 || !hasCoordinates(passenger)) return null;

  const driverBearing = bearing(...route[0], ...route[route.length - 1]);
  const bearingDiff = bearingDifference(driverBearing, direction(passenger));
  if (bearingDiff > BEARING_MAX_DIFF_DEG) return null;

  const pickup = pointToPolyline(
    passenger.startLng, passenger.startLat, route, POLYLINE_PICKUP_THRESHOLD_KM,
  );
  if (!pickup) return null;

  const dropoff = pointToPolyline(
    passenger.endLng, passenger.endLat, route, POLYLINE_DROPOFF_THRESHOLD_KM,
  );
  if (!dropoff || pickup.globalT >= dropoff.globalT) return null;

  return {
    bearingDiff,
    pickupDist: pickup.distance,
    dropoffDist: dropoff.distance,
    pickupT: pickup.globalT,
    dropoffT: dropoff.globalT,
    pickupSegment: pickup.segmentIndex,
    dropoffSegment: dropoff.segmentIndex,
    usedPolyline: true,
  };
}

export function isWithinTimeWindow(
  userTime: string | Date | null | undefined,
  rideTime: string | Date | null | undefined,
): boolean {
  if (!userTime || !rideTime) return true;
  const diffMin =
    Math.abs(new Date(userTime).getTime() - new Date(rideTime).getTime()) /
    60000;
  return diffMin <= TIME_WINDOW_MINUTES;
}

function proximityPoints(distance: number) {
  if (distance < 1) return 40;
  if (distance < 3) return 28;
  if (distance < 5) return 14;
  return 0;
}

// Partial coordinates are supported for legacy ride records. Fully located
// trips that failed both route checks must never match via this fallback.
function partialLocationScore(passenger: RideCoords, driver: RideCoords) {
  if (hasCoordinates(driver) && hasCoordinates(passenger)) return 0;
  if (driver.startLat == null || passenger.startLat == null) return 0;

  const pickup = calculateDistance(
    passenger.startLat, passenger.startLng ?? 0, driver.startLat, driver.startLng ?? 0,
  );
  const dropoff = calculateDistance(
    passenger.endLat ?? 0, passenger.endLng ?? 0, driver.endLat ?? 0, driver.endLng ?? 0,
  );
  return 20 + proximityPoints(pickup) + proximityPoints(dropoff);
}

export function calculateMatchScore(passenger: RideCoords, driver: RideCoords): number {
  if (!isWithinTimeWindow(passenger.departureTime, driver.departureTime)) return 0;

  const match = isOnDriverRoute(passenger, driver) ?? isOnDriverCorridor(passenger, driver);
  if (!match) return partialLocationScore(passenger, driver);

  // A route earns 15 points, plus up to 25 for direction, 35 for pickup
  // and 25 for drop-off. A precise polyline uses tighter distance bands.
  let score = 15 + Math.round(25 * (1 - match.bearingDiff / BEARING_MAX_DIFF_DEG));
  if (match.usedPolyline) {
    if (match.pickupDist < 0.3) score += 35;
    else if (match.pickupDist < 0.8) score += 30;
    else if (match.pickupDist < 1.2) score += 22;
    else score += 14;

    if (match.dropoffDist < 0.3) score += 25;
    else if (match.dropoffDist < 0.8) score += 22;
    else if (match.dropoffDist < 1.5) score += 15;
    else score += 8;
  } else {
    if (match.pickupDist < 0.5) score += 35;
    else if (match.pickupDist < 1.0) score += 28;
    else if (match.pickupDist < 1.5) score += 20;
    else score += 12;

    if (match.dropoffDist < 0.5) score += 25;
    else if (match.dropoffDist < 1.0) score += 20;
    else if (match.dropoffDist < 2.0) score += 13;
    else score += 6;
  }
  return Math.min(100, score);
}
