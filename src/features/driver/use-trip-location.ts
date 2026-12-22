"use client";

import { useEffect } from "react";
import { apiFetch } from "@/shared/http";
import { rideTripStatus, type RideLike } from "@/features/rides/ride";

// Refreshing the dashboard must not restart GPS polling for the same trips.
export function useTripLocation(rides: RideLike[]) {
  const activeIds = rides
    .filter((r) => (r.status === "open" || r.status === "full") && rideTripStatus(r) === "started")
    .map((r) => r.id)
    .join(",");
  useEffect(() => {
    if (!activeIds) return;
    const startedRideIds = activeIds.split(",");
    if (!navigator.geolocation) return;
    let cancelled = false;
    let locating = false;
    const post = () => {
      if (locating || document.hidden || !navigator.onLine) return;
      locating = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          locating = false;
          if (cancelled || document.hidden || !navigator.onLine) return;
          for (const rideId of startedRideIds) {
            void apiFetch(`/api/rides/${rideId}/location`, {
              method: "POST",
              body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            }).catch(() => undefined);
          }
        },
        () => {
          locating = false;
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 },
      );
    };
    post();
    const timer = setInterval(post, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeIds]);
}
