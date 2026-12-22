import type { RideLike } from "@/features/rides/ride";
import type { RideRequestLike } from "@/features/ride-requests/request";

interface DriverInfo {
  licenseNumber?: string;
  license_number?: string;
  nrcNumber?: string;
  nrc_number?: string;
  carModel?: string;
  car_model?: string;
  carPlate?: string;
  car_plate?: string;
  carColor?: string;
  car_color?: string;
  carYear?: number;
  car_year?: number;
  verified?: boolean;
  [key: string]: unknown;
}

export interface DashboardData {
  driver?: DriverInfo;
  rides?: RideLike[];
  offeredRides?: RideLike[];
  stats?: Record<string, number>;
  earnings?: { base?: number; bonus?: number; total?: number; rideCount?: number; passengerCount?: number };
  balance?: number;
  // Cash to collect (server-computed, see
  // /api/driver/dashboard): cash bookings are paid in person, never
  // through the wallet. byRide covers confirmed + completed cash
  // bookings only; cancelled / no-show owe nothing.
  cashToCollect?: {
    total?: number;
    byRide?: Array<{ rideId: string; count: number; amount: number }>;
  };
  pendingRequests?: RideRequestLike[];
  [key: string]: unknown;
}
