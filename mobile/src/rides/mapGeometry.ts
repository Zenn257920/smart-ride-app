import type { Point } from "../models";

export type Pixel = { x: number; y: number };
export const TILE = 256;
export const yangon = { lat: 16.8, lng: 96.15 };

export function project({ lat, lng }: Point): Pixel {
  const radians = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return {
    x: (lng + 180) / 360,
    y: (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2,
  };
}

export function fitRoute(points: Pixel[], width: number, height: number) {
  if (!points.length) return { center: project(yangon), zoom: 13 };
  let top = 1,
    left = 1,
    right = 0,
    bottom = 0;
  for (const { x, y } of points) {
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  const span = Math.max(
    (right - left) / Math.max(width, 1),
    (bottom - top) / Math.max(height, 1),
  );
  const zoom = Math.max(
    2,
    Math.min(16, Math.floor(Math.log2(1 / (TILE * span)))),
  );
  return { center: { x: (right + left) / 2, y: (bottom + top) / 2 }, zoom };
}

export function sheetStops(height: number, top: number) {
  const high = Math.max(130, height - top - 76);
  const middle = Math.min(
    // Leave a usable map above the sheet, even on short phones.
    Math.max(110, high - 165),
    Math.min(420, Math.max(340, height * 0.56)),
  );
  return [Math.min(90, middle), middle, high];
}

export function nearestStop(
  stops: number[],
  height: number,
  velocityY: number,
) {
  const target = height - velocityY * 115;
  return stops.reduce(
    (best, h, i) =>
      Math.abs(h - target) < Math.abs(stops[best] - target) ? i : best,
    0,
  );
}
