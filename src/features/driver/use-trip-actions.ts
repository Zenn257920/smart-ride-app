"use client";

import { useState } from "react";
import { useLanguage } from "@/shared/i18n/i18n";
import { apiFetch } from "@/shared/http";
import type { RideLike } from "@/features/rides/ride";

export function useTripActions(load: () => Promise<unknown>) {
  const { t } = useLanguage();
  const [noShowByRide, setNoShowByRide] = useState<Record<string, string[]>>({});
  const [completeMsg, setCompleteMsg] = useState("");
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [tripMsg, setTripMsg] = useState("");
  const [tripBusyId, setTripBusyId] = useState<string | null>(null);

  // The driver was paid at booking or acceptance. Completion records attendance only.
  async function completeRide(ride: RideLike) {
    setCompleteMsg("");
    setCompletingId(ride.id);
    try {
      const res = await apiFetch<{ noShow?: string[] }>(`/api/rides/${ride.id}/complete`, {
        method: "POST",
        body: JSON.stringify({ noShowBookingIds: noShowByRide[ride.id] ?? [] }),
      });
      const noShowCount = res.noShow?.length ?? 0;
      setCompleteMsg(noShowCount > 0 ? t("driver.completeNoShow", { n: noShowCount }) : t("driver.completeAll"));
      setNoShowByRide((prev) => {
        const next = { ...prev };
        delete next[ride.id];
        return next;
      });
      await load();
    } catch (e) {
      setCompleteMsg(e instanceof Error ? e.message : t("driver.completeFail"));
    } finally {
      setCompletingId(null);
    }
  }

  function toggleNoShow(rideId: string, bookingId: string) {
    setNoShowByRide((prev) => {
      const list = prev[rideId] ?? [];
      return {
        ...prev,
        [rideId]: list.includes(bookingId) ? list.filter((id) => id !== bookingId) : [...list, bookingId],
      };
    });
  }

  async function tripAction(ride: RideLike, action: "start" | "arrive") {
    setTripMsg("");
    setTripBusyId(ride.id);
    try {
      await apiFetch(`/api/rides/${ride.id}/trip`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setTripMsg(action === "start" ? t("driver.tripStarted") : t("driver.arrivalRecorded"));
      await load();
    } catch (e) {
      setTripMsg(e instanceof Error ? e.message : t("driver.tripFail"));
    } finally {
      setTripBusyId(null);
    }
  }

  return {
    noShowByRide,
    completeMsg,
    completingId,
    tripMsg,
    tripBusyId,
    completeRide,
    toggleNoShow,
    tripAction,
  };
}
