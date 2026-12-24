import { asArray } from "@/shared/http";

// API responses use both camelCase and snake_case. Normalize them here.

export interface RideLike {
  id: string;
  driverId?: string;
  driver_id?: string;
  driverName?: string;
  driver_name?: string;
  driver?: { id?: string; name?: string; phone?: string; rating?: number };
  // D3: present ONLY when the viewer is a party to a confirmed /
  // completed booking on this ride (server drops the key otherwise).
  driverPhone?: string;
  driver_phone?: string;
  // D4: trip state (scheduled | started | arrived) + latest driver
  // position, present on my-rides / driver-dashboard ride rows.
  tripStatus?: string;
  trip_status?: string;
  driverLat?: number;
  driver_lat?: number;
  driverLng?: number;
  driver_lng?: number;
  driverLocationAt?: string;
  driver_location_at?: string;
  startLabel?: string;
  start_label?: string;
  endLabel?: string;
  end_label?: string;
  startLat?: number;
  start_lat?: number;
  startLng?: number;
  start_lng?: number;
  endLat?: number;
  end_lat?: number;
  endLng?: number;
  end_lng?: number;
  departureTime?: string;
  departure_time?: string;
  seatsTotal?: number;
  seats_total?: number;
  seatsAvailable?: number;
  seats_available?: number;
  carModel?: string;
  car_model?: string;
  carPlate?: string;
  car_plate?: string;
  status?: string;
  routeCoordinates?: Array<[number, number]>;
  route_coordinates?: Array<[number, number]>;
  passengers?: Array<{ id?: string; name?: string; passengerId?: string; passenger_id?: string; passengerName?: string; phone?: string; passengerPhone?: string; passenger_phone?: string }>;
  passengerCount?: number;
  matchScore?: number;
  match_score?: number;
  matchPercentage?: number;
  match_percentage?: number;
  distanceKm?: number;
  distance_km?: number;
  fareShare?: number;
  fare_share?: number;
  appFee?: number;
  app_fee?: number;
  appCommissionPerPassenger?: number;
  totalPrice?: number;
  total_price?: number;
  discountedPrice?: number;
  discounted_price?: number;
  passengerPrice?: number;
  savings?: number;
  price?: number;
  [key: string]: unknown;
}

export interface BookingLike {
  id: string;
  rideId?: string;
  ride_id?: string;
  ride?: RideLike;
  passengerId?: string;
  passenger_id?: string;
  passengerName?: string;
  seats?: number;
  fareShare?: number;
  fare_share?: number;
  appFee?: number;
  app_fee?: number;
  totalPrice?: number;
  total_price?: number;
  paymentMethod?: string;
  payment_method?: string;
  status?: string;
  createdAt?: string;
  created_at?: string;
  departureTime?: string;
  departure_time?: string;
  [key: string]: unknown;
}

/** Search results put the quoted fare and seat count alongside the ride. */
export function ridesFromSearch(data: unknown): RideLike[] {
  return asArray<Record<string, unknown>>(data).map((match) => {
    const ride = (match.ride as Record<string, unknown> | undefined) ?? match;
    return {
      ...ride,
      driverName: match.driverName ?? ride.driverName,
      carModel: match.carModel ?? ride.carModel,
      carPlate: match.carPlate ?? ride.carPlate,
      seatsAvailable: match.seatsAvailable ?? ride.seatsAvailable,
      departureTime: match.departureTime ?? ride.departureTime,
      matchScore: match.matchScore,
      matchPercentage: match.matchPercentage,
      fareShare: match.fareShare,
      appFee: match.appCommissionPerPassenger,
      totalPrice: match.discountedPrice,
      savings: match.savings,
      distanceKm: match.passengerDistanceKm ?? ride.distanceKm,
    } as RideLike;
  });
}

export function rideStart(r: RideLike): string {
  return r.startLabel ?? r.start_label ?? "—";
}
export function rideEnd(r: RideLike): string {
  return r.endLabel ?? r.end_label ?? "—";
}
export function rideStartLat(r: RideLike): number | undefined {
  return r.startLat ?? r.start_lat ?? undefined;
}
export function rideStartLng(r: RideLike): number | undefined {
  return r.startLng ?? r.start_lng ?? undefined;
}
export function rideEndLat(r: RideLike): number | undefined {
  return r.endLat ?? r.end_lat ?? undefined;
}
export function rideEndLng(r: RideLike): number | undefined {
  return r.endLng ?? r.end_lng ?? undefined;
}
export function rideTime(r: RideLike): string | undefined {
  return r.departureTime ?? r.departure_time;
}
export function rideDriverId(ride?: RideLike): string | undefined {
  return ride?.driverId ?? ride?.driver_id ?? ride?.driver?.id;
}
export function rideDriverName(r: RideLike): string {
  return r.driverName ?? r.driver_name ?? r.driver?.name ?? "Driver";
}
export function rideCar(r: RideLike): string {
  return r.carModel ?? r.car_model ?? "";
}
export function ridePlate(r: RideLike): string {
  return r.carPlate ?? r.car_plate ?? "";
}
export function rideSeatsAvailable(r: RideLike): number | undefined {
  return r.seatsAvailable ?? r.seats_available;
}
export function rideSeatsTotal(r: RideLike): number | undefined {
  return r.seatsTotal ?? r.seats_total;
}
export function rideRoute(r: RideLike): Array<[number, number]> | undefined {
  return r.routeCoordinates ?? r.route_coordinates;
}
export function rideTotal(r: RideLike): number | undefined {
  return r.totalPrice ?? r.total_price ?? r.discountedPrice ?? r.discounted_price ?? r.passengerPrice ?? r.price;
}
export function rideFareShare(r: RideLike): number | undefined {
  return r.fareShare ?? r.fare_share;
}
export function rideAppFee(r: RideLike): number | undefined {
  return r.appFee ?? r.app_fee ?? r.appCommissionPerPassenger;
}
export function rideMatch(r: RideLike): number | undefined {
  return r.matchScore ?? r.match_score ?? r.matchPercentage ?? r.match_percentage;
}
export function rideDistance(r: RideLike): number | undefined {
  return r.distanceKm ?? r.distance_km;
}
export function ridePassengers(r: RideLike): Array<{ id?: string; name?: string; phone?: string }> {
  const p = (r.passengers ?? []) as Array<Record<string, unknown>>;
  return p.map((x) => ({
    id: (x.id ?? x.passengerId ?? x.passenger_id) as string | undefined,
    name: (x.name ?? x.passengerName ?? "Passenger") as string,
    // D3: only present when the server included it (viewer is the
    // ride's driver and the booking is confirmed). Never present on
    // search / open-ride lists, so strangers see no phone here.
    phone: (x.phone ?? x.passengerPhone ?? x.passenger_phone) as string | undefined,
  }));
}

/** The driver's phone for this ride, when the server included it (D3). */
export function rideDriverPhone(r: RideLike): string | undefined {
  return r.driverPhone ?? r.driver_phone ?? r.driver?.phone ?? undefined;
}

/** The trip state for this ride (D4), defaulting to 'scheduled'. */
export function rideTripStatus(r: RideLike): string {
  return r.tripStatus ?? r.trip_status ?? "scheduled";
}
