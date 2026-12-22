export async function apiFetch<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (data as { error?: unknown })?.error ??
      (data as { message?: unknown })?.message ??
      `Request failed (${res.status})`;
    throw new Error(typeof msg === "string" ? msg : `Request failed (${res.status})`);
  }
  return data as T;
}

/** Unwrap {data} / {items} / {rides} / plain-array responses into an array. */
export function asArray<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of ["data", "items", "rides", "requests", "bookings", "transactions", "notifications", "matches", "pendingRequests"]) {
      if (Array.isArray(o[k])) return o[k] as T[];
    }
  }
  return [];
}
