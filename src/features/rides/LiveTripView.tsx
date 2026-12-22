"use client";

import { useAutoRefresh } from "@/features/notifications/use-auto-refresh";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Check } from "lucide-react";
import { apiFetch } from "@/shared/http";
import { fmtTime } from "@/shared/format";
import { useLanguage } from "@/shared/i18n/i18n";

const RideMap = dynamic(() => import("@/features/maps/RideMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-[20px] bg-mint-soft text-sm text-forest/60">Loading map…</div>
  ),
});

interface LiveTrip {
  rideId: string;
  status: string;
  tripStatus: string;
  isLive: boolean;
  driverName?: string;
  driverLat?: number | null;
  driverLng?: number | null;
  driverLocationAt?: string | null;
  locationFresh?: boolean;
  startLabel?: string;
  startLat?: number;
  startLng?: number;
  endLabel?: string;
  endLat?: number;
  endLng?: number;
  routeCoordinates?: Array<[number, number]> | null;
}

/**
 * Passenger live view for one ride. Polls GET /api/rides/:id/live
 * every 10s while the trip is under way and shows the driver marker on
 * the map (autoFit off so the moving marker does not yank the view).
 * Only rendered for confirmed bookings whose trip has started/arrived.
 */
export function LiveTripView({ rideId }: { rideId: string }) {
  const { t } = useLanguage();
  const [live, setLive] = useState<LiveTrip | null>(null);
  const [error, setError] = useState("");

  useAutoRefresh(async (trigger) => {
    if (trigger === "fallback" && live && (live.tripStatus !== "started" || !["open", "full"].includes(live.status))) return;
    try {
      const d = await apiFetch<LiveTrip>(`/api/rides/${rideId}/live`);
      setLive(d);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("rides.liveUnavailable"));
    }
  }, 10_000);

  if (error && !live) return <p className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>;
  if (!live) return <p className="mt-3 text-sm text-forest/60 dark:text-mint/60">{t("rides.liveLoading")}</p>;

  const markers = [
    ...(live.startLat != null && live.startLng != null
      ? [{ lat: live.startLat, lng: live.startLng, label: live.startLabel ?? "Start", color: "green" as const }]
      : []),
    ...(live.endLat != null && live.endLng != null
      ? [{ lat: live.endLat, lng: live.endLng, label: live.endLabel ?? "End", color: "dark" as const }]
      : []),
    ...(live.driverLat != null && live.driverLng != null
      ? [{ lat: live.driverLat, lng: live.driverLng, label: `${live.driverName ?? "Driver"} (live)`, color: "mint" as const }]
      : []),
  ];
  const center =
    live.driverLat != null && live.driverLng != null
      ? { lat: live.driverLat, lng: live.driverLng }
      : live.startLat != null && live.startLng != null
        ? { lat: live.startLat, lng: live.startLng }
        : undefined;

  return (
    <div className="mt-3 rounded-[12px] bg-mint-soft p-3 dark:bg-[#1E1E1E]">
      <p className="text-sm font-medium">
        {live.tripStatus === "arrived" ? (
          <>
            <Check aria-hidden className="mr-1 inline h-4 w-4" />
            {t("rides.driverArrived")}
          </>
        ) : live.locationFresh ? (
          t("rides.liveOnWay")
        ) : (
          t("rides.liveStale")
        )}
      </p>
      {live.driverLocationAt ? (
        <p className="mt-1 text-xs text-forest/60 dark:text-mint/60">
          {t("rides.locationUpdated")}: {fmtTime(live.driverLocationAt)}
          {live.locationFresh ? "" : ` ${t("rides.locationStaleNote")}`}
        </p>
      ) : null}
      <div className="mt-3">
        <RideMap center={center} markers={markers} routeCoordinates={live.routeCoordinates ?? undefined} height={240} autoFit={false} />
      </div>
    </div>
  );
}
