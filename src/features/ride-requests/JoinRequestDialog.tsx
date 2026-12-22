"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";
import { fmtMMK } from "@/shared/format";
import { apiFetch } from "@/shared/http";
import LocationField from "@/features/maps/LocationField";
import { useTripLocations } from "@/features/maps/use-trip-locations";
import PricePreview from "@/features/rides/PricePreview";
import type { RideRequestLike } from "./request";

interface JoinRequestDialogProps {
  request: RideRequestLike;
  onClose: () => void;
  onJoined: (data: unknown) => Promise<void>;
}

export function JoinRequestDialog({ request, onClose, onJoined }: JoinRequestDialogProps) {
  const { t } = useLanguage();
  const { start, end, startField, endField, resolveLocations } = useTripLocations();
  const [joinError, setJoinError] = useState("");
  const [joiningBusy, setJoiningBusy] = useState(false);

  async function joinRequest() {
    const locations = await resolveLocations(t("req.pickup"), t("req.dropoff"));
    if ("missing" in locations) {
      setJoinError(t("req.missing", { missing: locations.missing }));
      return;
    }
    setJoinError("");
    setJoiningBusy(true);
    try {
      const data = await apiFetch<unknown>(`/api/ride-requests/${request.id}/join`, {
        method: "POST",
        body: JSON.stringify({
          startLabel: startField.value,
          startLat: locations.start.lat,
          startLng: locations.start.lng,
          endLabel: endField.value,
          endLat: locations.end.lat,
          endLng: locations.end.lng,
        }),
      });
      await onJoined(data);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : t("req.joinFail"));
    } finally {
      setJoiningBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-forest/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("req.joinTitle")}
    >
      <div className="card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-b-none p-6 sm:rounded-b-[20px]">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-medium">{t("req.joinTitle")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="inline-flex items-center justify-center rounded-full px-2 py-1 text-forest/60 hover:bg-mint-soft dark:text-mint/60"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-sm">
          {request.startLabel ?? request.start_label} → {request.endLabel ?? request.end_label}
        </p>
        <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
          {t("req.joinEstTotal", {
            amount: fmtMMK(request.estimatedPrice ?? request.estimated_price),
            n: (request.passengers ?? []).length + 1,
          })}
        </p>
        <div className="mt-4 space-y-4">
          <LocationField
            id="joinStartLocation"
            label={t("req.yourPickup")}
            {...startField}
          />
          <LocationField
            id="joinEndLocation"
            label={t("req.yourDropoff")}
            {...endField}
          />
          <PricePreview
            start={start}
            end={end}
            passengerCount={(request.passengers ?? []).length + 1}
            label={t("req.sharePreview")}
          />
          <p className="text-xs text-forest/60 dark:text-mint/60">{t("req.compatNote")}</p>
          {joinError ? (
            <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
              {joinError}
            </p>
          ) : null}
          <div className="flex gap-3">
            <button type="button" className="btn-outline flex-1 py-3.5" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary flex-1 py-3.5 text-base" disabled={joiningBusy} onClick={joinRequest}>
              {joiningBusy ? t("req.joining") : t("req.joinBtn")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
