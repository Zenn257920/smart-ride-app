import {
  BASE_FARE,
  RATE_PER_KM,
  DEFAULT_PRICE,
  APP_TAX_RATE,
  APP_COMMISSION_RATE,
  DRIVER_BONUS_RATE,
  PICKUP_THRESHOLD_KM,
  DROPOFF_THRESHOLD_KM,
  BEARING_MAX_DIFF_DEG,
  TIME_WINDOW_MINUTES,
  POLYLINE_PICKUP_THRESHOLD_KM,
  POLYLINE_DROPOFF_THRESHOLD_KM,
} from "./config";
import { calculateDistance, toRad } from "./geometry";
import { calculateMatchScore, isOnDriverCorridor, isOnDriverRoute, isWithinTimeWindow } from "./scoring";
import {
  calculateDistancePrice,
  calculatePassengerCost,
  calculatePriceFromCoords,
  calculateFairPriceBreakdown,
  calculatePriceBreakdown,
  estimatePrice,
} from "./pricing";
import type {
  LatLng,
  LocatedTrip,
  RideCoords,
  PassengerCoords,
  Ride,
  SegmentPassenger,
  SegmentData,
  PriceBreakdown,
  NewBookingPriceInput,
  NewBookingPrice,
  MatchResult,
  CarpoolGroup,
  OptimalRoute,
} from "./types";

/**
 * Route matching + fair pricing — pure logic, no I/O, no browser APIs.
 *
 * Shared by the browser and server. Pricing stays independent of storage and networking.
 */
export class RouteMatcher {
  readonly BASE_FARE = BASE_FARE;
  readonly RATE_PER_KM = RATE_PER_KM;
  readonly DEFAULT_PRICE = DEFAULT_PRICE;

  readonly APP_TAX_RATE = APP_TAX_RATE;

  readonly DRIVER_BONUS_RATE = DRIVER_BONUS_RATE;
  readonly APP_COMMISSION_RATE = APP_COMMISSION_RATE;

  readonly PICKUP_THRESHOLD_KM = PICKUP_THRESHOLD_KM;
  readonly DROPOFF_THRESHOLD_KM = DROPOFF_THRESHOLD_KM;
  readonly BEARING_MAX_DIFF_DEG = BEARING_MAX_DIFF_DEG;
  readonly TIME_WINDOW_MINUTES = TIME_WINDOW_MINUTES;

  readonly POLYLINE_PICKUP_THRESHOLD_KM = POLYLINE_PICKUP_THRESHOLD_KM;
  readonly POLYLINE_DROPOFF_THRESHOLD_KM = POLYLINE_DROPOFF_THRESHOLD_KM;

  readonly calculateDistance = calculateDistance;
  readonly toRad = toRad;
  readonly calculateDistancePrice = calculateDistancePrice;
  readonly calculatePassengerCost = calculatePassengerCost;
  readonly calculatePriceFromCoords = calculatePriceFromCoords;
  readonly calculateFairPriceBreakdown = calculateFairPriceBreakdown;
  readonly calculatePriceBreakdown = calculatePriceBreakdown;
  readonly estimatePrice = estimatePrice;
  readonly isOnDriverCorridor = isOnDriverCorridor;
  readonly isOnDriverRoute = isOnDriverRoute;
  readonly calculateMatchScore = calculateMatchScore;

  /**
   * Build segmentData for calculateFairPriceBreakdown from passenger/driver objects.
   *
   * Resolves each passenger's pickupT/dropoffT on the driver's route using
   * isOnDriverRoute() or isOnDriverCorridor(). Falls back to proportional
   * estimation from straight-line distances when no route match is found.
   *
   * @returns segmentData or null if insufficient data
   */
  buildSegmentData(
    passengers: PassengerCoords[],
    driver: RideCoords,
    totalRouteKm: number,
  ): SegmentData | null {
    if (!passengers || passengers.length === 0 || totalRouteKm <= 0) {
      return null;
    }

    const segPassengers: SegmentPassenger[] = [];
    for (const p of passengers) {
      if (p.startLat == null || p.endLat == null) {
        // Can't determine position on route — return null to use fallback
        return null;
      }

      const match = this.isOnDriverRoute(p, driver) ?? this.isOnDriverCorridor(p, driver);

      if (match) {
        segPassengers.push({
          id: p.id || p.passengerId || `p${segPassengers.length}`,
          startT: match.pickupT,
          endT: match.dropoffT,
        });
      } else {
        // Estimate T position from straight-line distance ratios
        const startDist = this.calculateDistance(
          driver.startLat as number,
          driver.startLng as number,
          p.startLat,
          p.startLng as number,
        );
        const endDist = this.calculateDistance(
          driver.startLat as number,
          driver.startLng as number,
          p.endLat,
          p.endLng as number,
        );
        const driverDist = this.calculateDistance(
          driver.startLat as number,
          driver.startLng as number,
          driver.endLat as number,
          driver.endLng as number,
        );
        if (driverDist <= 0) return null;

        segPassengers.push({
          id: p.id || p.passengerId || `p${segPassengers.length}`,
          startT: Math.min(1, startDist / driverDist),
          endT: Math.min(1, endDist / driverDist),
        });
      }
    }

    return { totalRouteKm, passengers: segPassengers };
  }

  buildDetourWaypoints(passenger: LocatedTrip): LatLng[] {
    return [
      { lat: passenger.startLat, lng: passenger.startLng },
      { lat: passenger.endLat, lng: passenger.endLng },
    ];
  }

  getPassengerDistance(
    passenger: PassengerCoords,
    driver: RideCoords,
  ): number {
    if (passenger.startLat != null && passenger.endLat != null) {
      return this.calculateDistance(
        passenger.startLat,
        passenger.startLng as number,
        passenger.endLat,
        passenger.endLng as number,
      );
    }

    if (driver.startLat != null && driver.endLat != null) {
      return this.calculateDistance(
        driver.startLat,
        driver.startLng as number,
        driver.endLat,
        driver.endLng as number,
      );
    }
    return 0;
  }

  /**
   * Price a new booking on a ride — the ONE pricing function both search
   * (findOptimalMatches) and booking (POST /api/rides/:id/book) use, so
   * the price a rider sees is the price they are charged (A2).
   *
   * First rider: pays the full listed price + 5% fee. 2nd+ rider: the
   * fair segment split is recomputed over everyone on board (existing
   * passengers + the new rider) and the new rider pays their segment
   * breakdown — never the old simple split floor(basePrice / N).
   *
   * Callers pass the new rider's ACTUAL pickup/dropoff coords when they
   * have them (search does; booking does when the client sends the coords
   * it searched with). Without them the rider is treated as riding the
   * driver's full route, exactly as search treats a booking's passengers.
   */
  priceNewBooking(input: NewBookingPriceInput): NewBookingPrice {
    const { basePrice, distanceKm, ride, existingPassengers, newRider } =
      input;
    const passengerKm = this.getPassengerDistance(newRider, ride);
    const totalPassengers = existingPassengers.length + 1;
    const isFirstRider = totalPassengers === 1;

    if (isFirstRider) {
      const appTax = Math.floor(basePrice * this.APP_TAX_RATE);
      const breakdown: PriceBreakdown = {
        fareShare: basePrice,
        driverBonusPerPassenger: 0,
        appCommissionPerPassenger: appTax,
        passengerPrice: basePrice + appTax,
        distanceKm: Math.round(passengerKm * 10) / 10,
        weightPercent: 100,
      };
      return { isFirstRider: true, breakdowns: [breakdown], newRider: breakdown };
    }

    const existingPassengerDistances = existingPassengers.map((p) => {
      if (p.startLat != null && p.endLat != null) {
        return this.calculateDistance(
          p.startLat,
          p.startLng as number,
          p.endLat,
          p.endLng as number,
        );
      }
      if (ride.startLat != null && ride.endLat != null) {
        return this.calculateDistance(
          ride.startLat,
          ride.startLng as number,
          ride.endLat,
          ride.endLng as number,
        );
      }
      return passengerKm || 10;
    });
    const allDistances = [...existingPassengerDistances, passengerKm || 10];

    const allPassengerObjs: PassengerCoords[] = [
      ...existingPassengers.map((p, i) => ({
        id: p.id || p.passengerId || `p${i}`,
        startLat: p.startLat ?? ride.startLat,
        startLng: p.startLng ?? ride.startLng,
        endLat: p.endLat ?? ride.endLat,
        endLng: p.endLng ?? ride.endLng,
      })),
      {
        id: newRider.id || newRider.passengerId || "new",
        startLat: newRider.startLat,
        startLng: newRider.startLng,
        endLat: newRider.endLat,
        endLng: newRider.endLng,
      },
    ];

    const driverRouteKm =
      distanceKm ||
      this.getPassengerDistance(
        {
          startLat: ride.startLat,
          startLng: ride.startLng,
          endLat: ride.endLat,
          endLng: ride.endLng,
        },
        ride,
      ) ||
      allDistances.reduce((a, b) => Math.max(a, b), 0);

    const segmentData = this.buildSegmentData(
      allPassengerObjs,
      ride,
      driverRouteKm,
    );
    // Split the LISTED price (basePrice) — the solo trip price the first
    // rider paid — not a re-derived price from the ride's rounded
    // distanceKm (3.5 vs the precise 3.494 km adds ~3 Ks and makes the
    // split total exceed what the first rider paid).
    const breakdowns = segmentData
      ? this.calculateFairPriceBreakdown(basePrice, allDistances, { segmentData })
      : this.calculateFairPriceBreakdown(basePrice, allDistances);

    return {
      isFirstRider: false,
      breakdowns,
      newRider: breakdowns[breakdowns.length - 1],
    };
  }

  findOptimalMatches(
    userRequest: PassengerCoords,
    availableRides: Ride[],
  ): MatchResult[] {
    const scoredRides = availableRides
      .map((ride) => ({
        ride,
        score: this.calculateMatchScore(userRequest, ride),

        routeMatched: this.isOnDriverRoute(userRequest, ride) !== null,
        corridorPassed: this.isOnDriverCorridor(userRequest, ride) !== null,
      }))

      .filter(({ ride, score, routeMatched, corridorPassed }) => {
        if (
          !isWithinTimeWindow(
            userRequest.departureTime,
            ride.departureTime,
          )
        )
          return false;

        if (routeMatched) return score > 30;

        const hasCoords = ride.startLat != null && userRequest.startLat != null;
        if (hasCoords && !corridorPassed) return false;
        return score > 30;
      });

    scoredRides.sort((a, b) => b.score - a.score);

    return scoredRides.slice(0, 5).map(({ ride, score }) => {
      const basePrice = ride.price || this.DEFAULT_PRICE;

      // One shared pricing path with POST /api/rides/:id/book (A2): the
      // price shown here is the price booking charges for the same inputs.
      const priced = this.priceNewBooking({
        basePrice,
        distanceKm: ride.distanceKm,
        ride,
        existingPassengers: ride.passengers || [],
        newRider: userRequest,
      });

      if (priced.isFirstRider) {
        const myBreakdown = priced.newRider;
        return {
          ...ride,
          matchScore: score,
          matchPercentage: score,
          originalPrice: basePrice,
          isFirstRider: true,
          discountedPrice: myBreakdown.passengerPrice,
          fareShare: myBreakdown.fareShare,
          driverBonusPerPassenger: 0,
          appCommissionPerPassenger: myBreakdown.appCommissionPerPassenger,
          driverEarnings: basePrice,
          appCommissionTotal: myBreakdown.appCommissionPerPassenger,
          savings: 0,
          savingsPercentage: 0,
          totalPassengers: 1,
          passengerDistanceKm: myBreakdown.distanceKm,
          passengerWeightPercent: 100,
        };
      }

      const myBreakdown = priced.newRider;
      const breakdowns = priced.breakdowns;

      return {
        ...ride,
        matchScore: score,
        matchPercentage: score,
        originalPrice: basePrice,
        isFirstRider: false,
        discountedPrice: myBreakdown.passengerPrice,
        fareShare: myBreakdown.fareShare,
        driverBonusPerPassenger: 0,
        appCommissionPerPassenger: myBreakdown.appCommissionPerPassenger,
        driverEarnings: basePrice,
        appCommissionTotal: breakdowns.reduce(
          (sum, b) => sum + b.appCommissionPerPassenger,
          0,
        ),
        savings: basePrice - myBreakdown.passengerPrice,
        savingsPercentage: Math.round(
          ((basePrice - myBreakdown.passengerPrice) / basePrice) * 100,
        ),
        totalPassengers: breakdowns.length,
        passengerDistanceKm: myBreakdown.distanceKm,
        passengerWeightPercent: myBreakdown.weightPercent,
      };
    });
  }

  suggestCarpoolGroups(requests: PassengerCoords[]): CarpoolGroup[] {
    const groups: CarpoolGroup[] = [];
    const used = new Set<number>();

    for (let i = 0; i < requests.length; i++) {
      if (used.has(i)) continue;
      const group = [requests[i]];
      used.add(i);

      for (let j = i + 1; j < requests.length; j++) {
        if (used.has(j) || group.length >= 4) continue;

        const fwd = this.isOnDriverCorridor(requests[j], requests[i]);
        const rev = this.isOnDriverCorridor(requests[i], requests[j]);

        if (fwd !== null || rev !== null) {
          group.push(requests[j]);
          used.add(j);
        } else {
          const hasCoords =
            requests[i].startLat != null && requests[j].startLat != null;
          if (!hasCoords) {
            const startDist = this.calculateDistance(
              requests[i].startLat ?? 0,
              requests[i].startLng ?? 0,
              requests[j].startLat ?? 0,
              requests[j].startLng ?? 0,
            );
            const endDist = this.calculateDistance(
              requests[i].endLat ?? 0,
              requests[i].endLng ?? 0,
              requests[j].endLat ?? 0,
              requests[j].endLng ?? 0,
            );
            if (startDist < 2 && endDist < 2) {
              group.push(requests[j]);
              used.add(j);
            }
          }
        }
      }

      if (group.length > 1) {
        const distances = group.map((req) => {
          if (req.startLat != null && req.endLat != null) {
            return this.calculateDistance(
              req.startLat,
              req.startLng as number,
              req.endLat,
              req.endLng as number,
            );
          }
          return 10;
        });

        // Use the first member as the "driver" reference for segment data
        const leader = group[0];
        const leaderKm = distances[0] || 10;
        const maxKm = distances.reduce((a, b) => Math.max(a, b), leaderKm);
        const segmentData = this.buildSegmentData(
          group.map((req, idx) => ({
            id: req.id || req.passengerId || `p${idx}`,
            startLat: req.startLat,
            startLng: req.startLng,
            endLat: req.endLat,
            endLng: req.endLng,
          })),
          leader,
          maxKm,
        );

        const breakdowns = segmentData
          ? this.calculateFairPriceBreakdown(0, distances, { segmentData })
          : this.calculateFairPriceBreakdown(0, distances);
        const totalFares = breakdowns.reduce((s, b) => s + b.fareShare, 0);

        groups.push({
          passengers: group,
          count: group.length,
          totalPrice: totalFares,
          driverEarnings: totalFares,
          appCommissionTotal: breakdowns.reduce(
            (sum, b) => sum + b.appCommissionPerPassenger,
            0,
          ),
          perPassengerBreakdowns: breakdowns,

          pricePerPerson: Math.floor(
            breakdowns.reduce((sum, b) => sum + b.passengerPrice, 0) /
              group.length,
          ),
          savingsPerPerson: 0,
          totalSavings: 0,
        });
      }
    }
    return groups;
  }

  calculateOptimalRoute(
    startCoords: LatLng,
    endCoords: LatLng,
    waypoints: LatLng[] = [],
  ): OptimalRoute {
    const allPoints = [startCoords, ...waypoints, endCoords];
    let totalDistance = 0;
    for (let i = 0; i < allPoints.length - 1; i++) {
      totalDistance += this.calculateDistance(
        allPoints[i].lat,
        allPoints[i].lng,
        allPoints[i + 1].lat,
        allPoints[i + 1].lng,
      );
    }
    return {
      distance: totalDistance,
      estimatedTime: totalDistance * 3,
      waypoints,
    };
  }
}

export const routeMatcher = new RouteMatcher();
