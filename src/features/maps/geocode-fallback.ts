import type { GeocodeHit, LatLng } from "./directions";

/** Use selected coordinates when available. Otherwise try the first geocoding result. */
export async function resolveTypedLocation(
  label: string,
  existing: LatLng | null,
  geocodeFn: (q: string) => Promise<GeocodeHit[]>,
): Promise<{ coords: LatLng | null; label: string | null }> {
  if (existing) return { coords: existing, label: null };
  const q = label.trim();
  if (!q) return { coords: null, label: null };
  try {
    const hits = await geocodeFn(q);
    const first = hits[0];
    if (first) {
      return {
        coords: { lat: first.lat, lng: first.lng },
        label: first.label,
      };
    }
  } catch {
    /* no match — the caller reports the missing field */
  }
  return { coords: null, label: null };
}
