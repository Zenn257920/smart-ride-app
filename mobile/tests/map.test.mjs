import assert from "node:assert/strict";
import test from "node:test";
import {
  fitRoute,
  nearestStop,
  project,
  sheetStops,
  TILE,
  yangon,
} from "../src/rides/mapGeometry.ts";

test("empty maps open in Yangon and coincident stops keep a usable zoom", () => {
  const center = project(yangon);
  assert.deepEqual(fitRoute([], 320, 210), { center, zoom: 13 });
  assert.deepEqual(fitRoute([center, center], 320, 210), { center, zoom: 16 });
  assert.deepEqual(project({ lat: 0, lng: 0 }), { x: 0.5, y: 0.5 });
});

test("route fit includes bends and live location within the unobstructed area", () => {
  const points = [
    yangon,
    { lat: 16.84, lng: 96.1 },
    { lat: 16.82, lng: 96.22 },
    { lat: 16.77, lng: 96.2 },
  ].map(project);
  for (const [width, height] of [
    [210, 110],
    [300, 400],
    [640, 180],
  ]) {
    const { center, zoom } = fitRoute(points, width, height);
    const pixels = TILE * 2 ** zoom;
    for (const p of points) {
      assert.ok(Math.abs(p.x - center.x) * pixels <= width / 2);
      assert.ok(Math.abs(p.y - center.y) * pixels <= height / 2);
    }
  }
});

test("sheet positions leave room for the search bar and follow swipe direction", () => {
  for (const [height, top] of [
    [310, 24],
    [572, 35],
    [812, 48],
    [1024, 0],
  ]) {
    const stops = sheetStops(height, top);
    const [small, medium, large] = stops;
    assert.ok(
      small > 0 &&
        small < medium &&
        medium < large &&
        large <= height - top - 76,
    );
    assert.equal(nearestStop(stops, medium, 0), 1);
    assert.equal(nearestStop(stops, medium, -4), 2);
    assert.equal(nearestStop(stops, medium, 4), 0);
    assert.equal(nearestStop(stops, small + 5, 0), 0);
  }
});
