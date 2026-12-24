// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { tripQuery, YANGON } from "@/features/maps/directions";
import { useTripLocations } from "@/features/maps/use-trip-locations";

let root: Root;
let form: ReturnType<typeof useTripLocations>;
const lookup = vi.fn();
const pickup = { label: "Hledan", lat: 16.83, lng: 96.13 };
const dropoff = { label: "Sule", lat: 16.77, lng: 96.16 };

function TestForm() {
  form = useTripLocations();
  return null;
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", lookup.mockReset());
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(createElement(TestForm)));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

test("selected map points retain their coordinates without a network lookup", async () => {
  act(() => {
    form.startField.onSelect(pickup);
    form.endField.onSelect(dropoff);
  });
  expect(await form.resolveLocations("From", "To")).toEqual({
    start: { lat: pickup.lat, lng: pickup.lng },
    end: { lat: dropoff.lat, lng: dropoff.lng },
  });
  expect(lookup).not.toHaveBeenCalled();
  act(() => form.clearLocations());
  expect(form.start).toBeNull();
  expect(form.endField.value).toBe("");
});

test("editing a selection clears stale coordinates and resolves only the typed field", async () => {
  act(() => {
    form.startField.onSelect(pickup);
    form.endField.onSelect(pickup);
  });
  act(() => form.endField.onChange(" Sule "));
  expect(form.end).toBeNull();
  lookup.mockResolvedValue(Response.json([{ ...dropoff, display_name: "Sule Pagoda" }]));
  await act(async () => {
    const route = await form.resolveLocations("From", "To");
    expect(route).toMatchObject({ end: { lat: dropoff.lat, lng: dropoff.lng } });
  });
  expect(lookup).toHaveBeenCalledTimes(1);
  expect(lookup.mock.calls[0][0]).toBe("/api/geocode?q=Sule");
  expect(form.endLabel).toBe("Sule Pagoda");
});

test("reports both missing fields when the typed lookup fails and the other is blank", async () => {
  lookup.mockRejectedValue(new Error("offline"));
  act(() => form.startField.onChange(" unknown "));
  expect(await form.resolveLocations("Pickup", "Dropoff")).toEqual({
    missing: 'Pickup ("unknown") / Dropoff',
  });
  expect(lookup).toHaveBeenCalledTimes(1);
});

test("map taps fill pickup then dropoff and stop once both are selected", () => {
  const map = () => form.mapProps("Picked on map");
  expect(map()).toMatchObject({ center: YANGON, markers: [] });
  act(() => map().onPick(pickup.lat, pickup.lng));
  act(() => map().onPick(dropoff.lat, dropoff.lng));
  act(() => map().onPick(0, 0));

  expect(map().center).toEqual({ lat: pickup.lat, lng: pickup.lng });
  expect(map().markers).toEqual([
    { ...pickup, label: "Start: Picked on map", color: "green" },
    { ...dropoff, label: "End: Picked on map", color: "dark" },
  ]);
  expect(lookup).not.toHaveBeenCalled();
});

test("trip searches send both coordinate pairs and a UTC departure", () => {
  const departure = new Date("2028-03-08T14:30:00+06:30");
  expect(Object.fromEntries(tripQuery(pickup, dropoff, departure))).toEqual({
    startLat: "16.83", startLng: "96.13", endLat: "16.77", endLng: "96.16",
    departureTime: "2028-03-08T08:00:00.000Z",
  });
});
