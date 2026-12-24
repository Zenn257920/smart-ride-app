"use client";

import { useCallback, useState } from "react";
import { geocode, YANGON, type GeocodeHit, type LatLng } from "./directions";
import { resolveTypedLocation } from "./geocode-fallback";

function useLocationInput() {
  const [label, setLabel] = useState("");
  const [coords, setCoords] = useState<LatLng | null>(null);

  // Editing a label invalidates the previous selection.
  function onChange(value: string) {
    setLabel(value);
    setCoords(null);
  }

  const onSelect = useCallback(({ label, lat, lng }: GeocodeHit) => {
    setLabel(label);
    setCoords({ lat, lng });
  }, []);

  async function resolve() {
    if (coords) return coords;
    const result = await resolveTypedLocation(label, coords, geocode);
    if (result.coords) {
      setCoords(result.coords);
      if (result.label) setLabel(result.label);
    }
    return result.coords;
  }

  return { coords, field: { value: label, onChange, onSelect }, resolve };
}

function missingField(name: string, value: string) {
  return value.trim() ? name + ' ("' + value.trim() + '")' : name;
}

type ResolvedLocations = { start: LatLng; end: LatLng } | { missing: string };

export function useTripLocations() {
  const pickup = useLocationInput();
  const dropoff = useLocationInput();

  async function resolveLocations(from: string, to: string): Promise<ResolvedLocations> {
    const start = await pickup.resolve();
    const end = await dropoff.resolve();
    if (start && end) return { start, end };

    const missing = [];
    if (!start) missing.push(missingField(from, pickup.field.value));
    if (!end) missing.push(missingField(to, dropoff.field.value));
    return { missing: missing.join(" / ") };
  }

  function clearLocations() {
    pickup.field.onChange("");
    dropoff.field.onChange("");
  }

  function mapProps(pickedLabel: string) {
    const start = pickup.coords;
    const end = dropoff.coords;
    return {
      center: start ?? YANGON,
      markers: [
        ...(start ? [{ ...start, label: "Start: " + pickup.field.value, color: "green" as const }] : []),
        ...(end ? [{ ...end, label: "End: " + dropoff.field.value, color: "dark" as const }] : []),
      ],
      onPick(lat: number, lng: number) {
        const point = { lat, lng, label: pickedLabel };
        if (!start) pickup.field.onSelect(point);
        else if (!end) dropoff.field.onSelect(point);
      },
    };
  }

  return {
    mapProps,
    start: pickup.coords,
    end: dropoff.coords,
    startLabel: pickup.field.value,
    endLabel: dropoff.field.value,
    startField: pickup.field,
    endField: dropoff.field,
    resolveLocations,
    clearLocations,
  };
}
