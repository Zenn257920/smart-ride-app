export type Role = "driver" | "passenger";

export interface User {
  id: string;
  name: string;
  email: string;
  user_type?: Role;
}

export interface Point {
  lat: number;
  lng: number;
}
export interface Place extends Point {
  label: string;
}

export interface Journey {
  startLabel: string;
  startLat: number;
  startLng: number;
  endLabel: string;
  endLat: number;
  endLng: number;
}

export interface Ride extends Journey {
  id: string;
  departureTime: string;
  status: string;
  tripStatus: string;
  carModel: string;
  carPlate: string;
  driverName?: string;
  driverPhone?: string;
  seatsAvailable: number;
  seatsTotal: number;
  passengers?: { id: string; passengerName: string; passengerPhone?: string }[];
}

export interface Booking {
  id: string;
  status: string;
  ride: Ride | null;
  totalPrice: number;
  seats: number;
  paymentMethod: string;
}

export interface RideRequest extends Journey {
  id: string;
  passengerId: string;
  departureTime: string;
  estimatedPrice: number;
  status: string;
  matchScore?: number;
  passengers: (Journey & { passengerId: string; paidAmount: number })[];
}

export interface Match {
  ride: Ride | null;
  driverName: string;
  discountedPrice: number;
  matchScore: number;
  seatsAvailable: number;
}

export interface DriverData {
  offeredRides: Ride[];
  pendingRequests: RideRequest[];
  stats: { activeRides: number; totalEarnings: number };
  cashToCollect: { total: number };
}

export interface Balance {
  balance: number;
  pendingTopups: number;
  heldPrepayments: number;
}
export interface Transaction {
  id: string;
  type: string;
  amount: number;
  status: string;
  description?: string;
  createdAt: string;
}
export interface Account {
  provider: string;
  accountNumber: string;
  accountName: string;
}

export function journey(start: Place, end: Place): Journey {
  return {
    startLabel: start.label,
    startLat: start.lat,
    startLng: start.lng,
    endLabel: end.label,
    endLat: end.lat,
    endLng: end.lng,
  };
}

export function money(amount: number) {
  return Math.round(amount).toLocaleString("en-US") + " MMK";
}

export function when(value: string | Date) {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function query(data: Record<string, string | number>) {
  return Object.entries(data)
    .map(([key, value]) => key + "=" + encodeURIComponent(value))
    .join("&");
}
