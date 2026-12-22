import { BASE_FARE, RATE_PER_KM, APP_TAX_RATE } from "./config";
import { calculateDistance } from "./geometry";
import type {
  SegmentData,
  FairPriceOptions,
  PriceBreakdown,
  PriceEstimate,
  CoordsPrice,
} from "./types";

interface Segment {
  segStart: number;
  segEnd: number;
  segKm: number;
  ridersOnSegment: number[];
}

export function calculateDistancePrice(distanceKm: number): number {
  return BASE_FARE + Math.floor(distanceKm * RATE_PER_KM);
}

export function calculatePassengerCost(distanceKm: number): number {
  const subtotal = calculateDistancePrice(distanceKm);
  return Math.floor(subtotal * (1 + APP_TAX_RATE));
}

export function calculatePriceFromCoords(
  startLat: number | null | undefined,
  startLng: number | null | undefined,
  endLat: number | null | undefined,
  endLng: number | null | undefined,
): CoordsPrice | null {
  if (
    startLat == null ||
    startLng == null ||
    endLat == null ||
    endLng == null
  ) {
    return null;
  }
  const distanceKm = calculateDistance(
    startLat,
    startLng,
    endLat,
    endLng,
  );
  const subtotal = calculateDistancePrice(distanceKm);
  const appTax = Math.floor(subtotal * APP_TAX_RATE);
  const passengerCost = subtotal + appTax;
  return {
    price: subtotal,
    passengerCost,
    appTax,
    distanceKm: Math.round(distanceKm * 10) / 10,
  };
}

/**
 * Calculate fair price breakdown for shared rides.
 *
 * When segmentData is provided, uses segment-based pricing where each
 * segment of the route is split among riders present on that segment.
 * Otherwise falls back to individual distance-based pricing.
 *
 * @param totalRoutePrice - Base route price (the solo trip price;
 *   used in segment mode as the total to split among riders, and in
 *   the equal-share fallback when the total distance is zero)
 * @param passengerDistances - Each passenger's individual distance
 * @param options - Optional configuration
 * @param options.segmentData - Segment-based pricing data
 */
export function calculateFairPriceBreakdown(
  totalRoutePrice: number,
  passengerDistances: number[],
  options?: FairPriceOptions,
): PriceBreakdown[] {
  if (passengerDistances.length === 0) {
    return [];
  }

  const totalKm = passengerDistances.reduce((a, b) => a + b, 0);

  if (totalKm === 0) {
    return passengerDistances.map(() =>
      equalShareBreakdown(totalRoutePrice, passengerDistances.length),
    );
  }

  if (options && options.segmentData) {
    return segmentBasedBreakdown(
      options.segmentData,
      passengerDistances,
      totalRoutePrice,
    );
  }

  return passengerDistances.map((myKm) => {
    const weight = myKm / totalKm;
    const fareShare = calculateDistancePrice(myKm);
    const appFee = Math.floor(fareShare * APP_TAX_RATE);
    const passengerPrice = fareShare + appFee;

    return {
      fareShare,
      driverBonusPerPassenger: 0,
      appCommissionPerPassenger: appFee,
      passengerPrice,
      distanceKm: Math.round(myKm * 10) / 10,
      weightPercent: Math.round(weight * 100),
    };
  });
}

/**
 * Segment-based pricing: split the driver's route into segments at each
 * passenger's pickup/dropoff point. Each segment's fare is divided equally
 * among riders present on that segment.
 *
 * The WHOLE trip price (base fare + distance charge) is split by
 * equivalent km, so the total collected never exceeds the solo trip
 * price: two full-route riders on a 3,247 trip pay 1,623 each, not
 * 2,373. The old code re-charged the full base fare (1,500) to every
 * rider via calculateDistancePrice(equivKm), so the total grew with
 * each joiner (a 6,000 trip became 4,000 each / 8,000 total).
 */
function segmentBasedBreakdown(
  segmentData: SegmentData,
  passengerDistances: number[],
  totalRoutePrice?: number,
): PriceBreakdown[] {
  const { totalRouteKm, passengers } = segmentData;

  // Collect all unique breakpoints (T values) from passenger start/end
  const breakpointSet = new Set<number>();
  breakpointSet.add(0);
  breakpointSet.add(1);
  for (const p of passengers) {
    breakpointSet.add(Math.max(0, Math.min(1, p.startT)));
    breakpointSet.add(Math.max(0, Math.min(1, p.endT)));
  }
  const breakpoints = Array.from(breakpointSet).sort((a, b) => a - b);

  // Build segments between consecutive breakpoints
  const segments: Segment[] = [];
  for (let i = 0; i < breakpoints.length - 1; i++) {
    const segStart = breakpoints[i];
    const segEnd = breakpoints[i + 1];
    const segKm = (segEnd - segStart) * totalRouteKm;

    // Find which passengers are riding on this segment
    const ridersOnSegment: number[] = [];
    for (let pIdx = 0; pIdx < passengers.length; pIdx++) {
      const p = passengers[pIdx];
      // Passenger rides segment if their range covers it
      // (startT <= segStart AND endT >= segEnd)
      if (p.startT <= segStart + 1e-9 && p.endT >= segEnd - 1e-9) {
        ridersOnSegment.push(pIdx);
      }
    }

    segments.push({ segStart, segEnd, segKm, ridersOnSegment });
  }

  // Accumulate equivalent km for each passenger
  const equivKm = new Array<number>(passengers.length).fill(0);
  for (const seg of segments) {
    if (seg.ridersOnSegment.length === 0) continue;
    const perPerson = seg.segKm / seg.ridersOnSegment.length;
    for (const pIdx of seg.ridersOnSegment) {
      equivKm[pIdx] += perPerson;
    }
  }

  // Total equivalent km determines each passenger's weight. The fare
  // is their weight of the WHOLE trip price (base + distance), so a
  // rider's share only ever goes down as more riders share the trip.
  const totalEquivKm = equivKm.reduce((a, b) => a + b, 0);
  const totalTripPrice =
    totalRoutePrice != null && totalRoutePrice > 0
      ? totalRoutePrice
      : calculateDistancePrice(totalRouteKm);

  // Calculate fare for each passenger based on their equivalent km
  return passengers.map((_, i) => {
    const myEquivKm = equivKm[i];
    const weight = totalEquivKm > 0 ? myEquivKm / totalEquivKm : 0;
    const fareShare = Math.floor(weight * totalTripPrice);
    const appFee = Math.floor(fareShare * APP_TAX_RATE);
    const passengerPrice = fareShare + appFee;

    return {
      fareShare,
      driverBonusPerPassenger: 0,
      appCommissionPerPassenger: appFee,
      passengerPrice,
      distanceKm: Math.round((passengerDistances[i] || myEquivKm) * 10) / 10,
      equivalentKm: Math.round(myEquivKm * 10) / 10,
      soloKm: Math.round(
        (passengerDistances[i] - (passengerDistances[i] - myEquivKm)) * 10,
      ) / 10,
      weightPercent: Math.round(weight * 100),
    };
  });
}

function equalShareBreakdown(
  totalRoutePrice: number,
  passengerCount: number,
): PriceBreakdown {
  const fareShare = Math.floor(totalRoutePrice / passengerCount);
  const appFee = Math.floor(fareShare * APP_TAX_RATE);
  return {
    fareShare,
    driverBonusPerPassenger: 0,
    appCommissionPerPassenger: appFee,
    passengerPrice: fareShare + appFee,
    distanceKm: 0,
    weightPercent: Math.round(100 / passengerCount),
  };
}

export function calculatePriceBreakdown(basePrice: number, passengerCount: number): {
  fareShare: number;
  driverBonusPerPassenger: number;
  appCommissionPerPassenger: number;
  passengerPrice: number;
  driverEarnings: number;
  driverBonusTotal: number;
  appCommissionTotal: number;
  savings: number;
  savingsPercentage: number;
} {
  const fareShare = Math.floor(basePrice / passengerCount);
  const appCommissionPerPassenger = Math.floor(
    fareShare * APP_TAX_RATE,
  );
  const passengerPrice = fareShare + appCommissionPerPassenger;
  const driverEarnings = basePrice;
  const appCommissionTotal = appCommissionPerPassenger * passengerCount;
  return {
    fareShare,
    driverBonusPerPassenger: 0,
    appCommissionPerPassenger,
    passengerPrice,
    driverEarnings,
    driverBonusTotal: 0,
    appCommissionTotal,
    savings: basePrice - passengerPrice,
    savingsPercentage: Math.round(
      ((basePrice - passengerPrice) / basePrice) * 100,
    ),
  };
}

export function estimatePrice(
  distanceKm: number,
  passengerCount?: number,
): PriceEstimate {
  const basePrice = calculateDistancePrice(distanceKm);
  const appTax = Math.floor(basePrice * APP_TAX_RATE);
  const passengerCost = basePrice + appTax;
  if (!passengerCount || passengerCount <= 1) {
    return {
      basePrice,
      discountedPrice: passengerCost,
      driverEarnings: basePrice,
      appCommissionTotal: appTax,
      savings: 0,
      savingsPercentage: 0,
    };
  }
  const breakdown = calculatePriceBreakdown(basePrice, passengerCount);
  return {
    basePrice,
    discountedPrice: breakdown.passengerPrice,
    driverEarnings: breakdown.driverEarnings,
    appCommissionTotal: breakdown.appCommissionTotal,
    savings: breakdown.savings,
    savingsPercentage: breakdown.savingsPercentage,
  };
}
