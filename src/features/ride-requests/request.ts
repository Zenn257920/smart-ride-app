export interface RideRequestLike {
  id: string;
  passengerId?: string;
  passenger_id?: string;
  passengerName?: string;
  passenger_name?: string;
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
  status?: string;
  estimatedPrice?: number;
  estimated_price?: number;
  prepaidAmount?: number;
  prepaid_amount?: number;
  passengers?: Array<{ id?: string; passengerId?: string; passenger_id?: string; name?: string; passengerName?: string; passenger_name?: string; fareShare?: number; totalPrice?: number; status?: string }>;
  passengerCount?: number;
  // Unified matching: best score (0–100) against the searched trip /
  // the driver's offered rides, or null when nothing matched.
  matchScore?: number | null;
  matchPercentage?: number | null;
  // The driver's ride that produced matchScore (pending / scored
  // variants only), or null.
  matchedRide?: { id: string; startLabel: string; endLabel: string } | null;
  // Search requestMatches only: joined members / seats left (4 max).
  memberCount?: number;
  seatsLeft?: number;
  [key: string]: unknown;
}
