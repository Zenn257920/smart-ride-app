import { apiFetch, asArray } from "@/shared/http";

export const YANGON: { lat: number; lng: number } = { lat: 16.8409, lng: 96.1735 };

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeocodeHit extends LatLng {
  label: string;
}

export function tripQuery(start: LatLng, end: LatLng, departure: Date): URLSearchParams {
  return new URLSearchParams({
    startLat: String(start.lat),
    startLng: String(start.lng),
    endLat: String(end.lat),
    endLng: String(end.lng),
    departureTime: departure.toISOString(),
  });
}

export async function geocode(q: string): Promise<GeocodeHit[]> {
  const data = await apiFetch<unknown>(`/api/geocode?q=${encodeURIComponent(q)}`);
  const arr = asArray<Record<string, unknown>>(data);
  return arr
    .map((x) => {
      const lat = Number(x.lat ?? x.latitude);
      const lng = Number(x.lon ?? x.lng ?? x.longitude);
      const label = String(x.display_name ?? x.displayName ?? x.label ?? x.name ?? "");
      if (!label || Number.isNaN(lat) || Number.isNaN(lng)) return null;
      return { label, lat, lng };
    })
    .filter((x): x is GeocodeHit => x !== null)
    .slice(0, 6);
}

export interface RouteResult {
  coordinates: Array<[number, number]>;
  distanceKm: number;
  durationMin: number;
}

export async function fetchRoute(
  start: LatLng,
  end: LatLng,
): Promise<RouteResult | null> {
  try {
    const data = await apiFetch<unknown>(
      `/api/route?start=${start.lng},${start.lat}&end=${end.lng},${end.lat}`,
    );
    const o = data as Record<string, unknown>;
    const routes = (o.routes as Array<Record<string, unknown>> | undefined) ?? [];
    const first = routes[0];
    if (first) {
      const geom = first.geometry as { coordinates?: Array<[number, number]> } | undefined;
      const coords = (geom?.coordinates ?? []).map(([lng, lat]): [number, number] => [lat, lng]);
      return {
        coordinates: coords.length ? coords : [[start.lat, start.lng], [end.lat, end.lng]],
        distanceKm: Number(first.distance ?? 0) / 1000,
        durationMin: Math.round(Number(first.duration ?? 0) / 60),
      };
    }
    if (Array.isArray(o.coordinates)) {
      const coords = (o.coordinates as Array<[number, number]>).map(([a, b]): [number, number] =>
        // Accept either [lat,lng] or OSRM [lng,lat]; Yangon lat ~16.8, lng ~96.2
        Math.abs(a - 16.8) < Math.abs(b - 16.8) ? [a, b] : [b, a],
      );
      return {
        coordinates: coords,
        distanceKm: Number(o.distanceKm ?? o.distance_km ?? 0),
        durationMin: Number(o.durationMin ?? 0),
      };
    }
    return null;
  } catch {
    return null;
  }
}
