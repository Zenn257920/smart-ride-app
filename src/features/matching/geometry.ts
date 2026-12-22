import type { PointProjection, PolylineProjection } from "./types";

export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function bearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function bearingDifference(a: number, b: number): number {
  return Math.abs(((a - b + 180) % 360) - 180);
}

export function pointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): PointProjection {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return { distance: calculateDistance(py, px, ay, ax), t: 0 };
  }

  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const nearestLat = ay + t * dy;
  const nearestLng = ax + t * dx;
  return {
    distance: calculateDistance(py, px, nearestLat, nearestLng),
    t,
  };
}

export function pointToPolyline(
  px: number,
  py: number,
  routeCoords: Array<[number, number]>,
  thresholdKm: number,
): PolylineProjection | null {
  let bestDist = Infinity;
  let bestSegment = -1;
  let bestT = 0;

  for (let i = 0; i < routeCoords.length - 1; i++) {
    const [aLat, aLng] = routeCoords[i];
    const [bLat, bLng] = routeCoords[i + 1];

    const result = pointToSegment(px, py, aLng, aLat, bLng, bLat);
    if (result.distance < bestDist) {
      bestDist = result.distance;
      bestSegment = i;
      bestT = result.t;
    }

    if (bestDist < 0.1) break;
  }

  if (bestDist > thresholdKm) return null;

  const globalT = (bestSegment + bestT) / (routeCoords.length - 1);

  return { distance: bestDist, segmentIndex: bestSegment, t: bestT, globalT };
}
