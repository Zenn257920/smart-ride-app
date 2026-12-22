
/** A latitude/longitude point. */
export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Coordinates shared by rides, ride requests and passengers.
 * All fields are optional/nullable because callers pass partial objects
 * (e.g. name-only requests with no coordinates at all).
 */
export interface RideCoords {
  id?: string;
  passengerId?: string;
  startLat?: number | null;
  startLng?: number | null;
  endLat?: number | null;
  endLng?: number | null;
  departureTime?: string | Date | null;
  /** Driver route polyline as [lat, lng] pairs (OSRM / Leaflet order). */
  routeCoordinates?: Array<[number, number]> | null;
}

/** A passenger (or ride request) taking part in a shared ride. */
export type PassengerCoords = RideCoords;

export interface LocatedTrip extends RideCoords {
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
}

/** A driver-offered ride. */
export interface Ride extends RideCoords {
  /** Listed ride price (MMK); falls back to DEFAULT_PRICE when absent. */
  price?: number;
  /** Driver's total route distance in km (when known). */
  distanceKm?: number;
  /** Passengers already on the ride. */
  passengers?: PassengerCoords[];
}

/** One passenger's position on the driver's route, normalised 0.0–1.0. */
export interface SegmentPassenger {
  id: string;
  /** Normalised position of the pickup on the driver's route. */
  startT: number;
  /** Normalised position of the dropoff on the driver's route. */
  endT: number;
}

/** Segment-based pricing input: the driver's route + each rider's span. */
export interface SegmentData {
  totalRouteKm: number;
  passengers: SegmentPassenger[];
}

export interface FairPriceOptions {
  segmentData?: SegmentData;
}

/** Per-passenger fare split returned by calculateFairPriceBreakdown. */
export interface PriceBreakdown {
  fareShare: number;
  driverBonusPerPassenger: number;
  appCommissionPerPassenger: number;
  passengerPrice: number;
  /** Passenger's own (or equivalent) distance, rounded to 1 decimal. */
  distanceKm: number;
  weightPercent: number;
  /** Segment mode only: km actually paid for after sharing splits. */
  equivalentKm?: number;
  /** Segment mode only: mirrors equivalentKm in the original. */
  soloKm?: number;
}

/** Result of isOnDriverCorridor / isOnDriverRoute. */
export interface CorridorMatch {
  bearingDiff: number;
  pickupDist: number;
  dropoffDist: number;
  pickupT: number;
  dropoffT: number;
  pickupSegment?: number;
  dropoffSegment?: number;
  usedPolyline?: boolean;
}

/** Nearest point on a segment or polyline. */
export interface PointProjection {
  distance: number;
  /** Segment-local parameter 0–1 (polyline: within the best segment). */
  t: number;
}

export interface PolylineProjection extends PointProjection {
  segmentIndex: number;
  /** Position along the whole route, 0–1. */
  globalT: number;
}

/** Input for priceNewBooking: one ride + the riders already on board. */
export interface NewBookingPriceInput {
  /** Listed ride price (MMK) — what the first rider pays as fareShare. */
  basePrice: number;
  /** Driver's total route distance in km (when known). */
  distanceKm?: number;
  /** Driver route: start/end coords + optional polyline. */
  ride: RideCoords;
  /** Passengers already confirmed on the ride, each with the coords they
   * ride (bookings store none, so callers pass the ride's own coords —
   * a full-route rider). */
  existingPassengers: PassengerCoords[];
  /** The rider now booking / being priced. */
  newRider: PassengerCoords;
}

/** Result of priceNewBooking: one breakdown per rider, new rider last. */
export interface NewBookingPrice {
  isFirstRider: boolean;
  /** Breakdowns in rider order: existing passengers first, new rider last. */
  breakdowns: PriceBreakdown[];
  /** The new rider's own breakdown (== breakdowns[breakdowns.length - 1]). */
  newRider: PriceBreakdown;
}

/** A ride enriched with its match score and the new rider's pricing. */
export interface MatchResult extends Ride {
  matchScore: number;
  matchPercentage: number;
  originalPrice: number;
  isFirstRider: boolean;
  discountedPrice: number;
  fareShare: number;
  driverBonusPerPassenger: number;
  appCommissionPerPassenger: number;
  driverEarnings: number;
  appCommissionTotal: number;
  savings: number;
  savingsPercentage: number;
  totalPassengers: number;
  passengerDistanceKm: number;
  passengerWeightPercent: number;
}

/** One suggested carpool group of compatible ride requests. */
export interface CarpoolGroup {
  passengers: PassengerCoords[];
  count: number;
  totalPrice: number;
  driverEarnings: number;
  appCommissionTotal: number;
  perPassengerBreakdowns: PriceBreakdown[];
  pricePerPerson: number;
  savingsPerPerson: number;
  totalSavings: number;
}

/** Price preview returned by estimatePrice. */
export interface PriceEstimate {
  basePrice: number;
  discountedPrice: number;
  driverEarnings: number;
  appCommissionTotal: number;
  savings: number;
  savingsPercentage: number;
}

/** Price for one passenger's own route (calculatePriceFromCoords). */
export interface CoordsPrice {
  price: number;
  passengerCost: number;
  appTax: number;
  distanceKm: number;
}

/** Route summary returned by calculateOptimalRoute. */
export interface OptimalRoute {
  distance: number;
  estimatedTime: number;
  waypoints: LatLng[];
}
