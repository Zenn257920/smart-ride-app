const base =
  process.env.EXPO_PUBLIC_API_URL || "https://smart-ride-app-eight.vercel.app";
export const origin = base.replace(/\/+$/, "");

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let onExpired: (() => void) | undefined;
export function listenForExpiry(handler?: () => void) {
  onExpired = handler;
}

async function request<T>(
  path: string,
  body?: object,
  key?: string,
): Promise<T> {
  if (!origin.startsWith("https://") && !__DEV__) {
    throw new Error("The API must use HTTPS.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    // Use the platform cookie jar. Never save passwords or session tokens in JS storage.
    const response = await fetch(`${origin}/api/${path}`, {
      method: body ? "POST" : "GET",
      credentials: "include",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json", Origin: origin } : {}),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401 && !path.startsWith("auth/")) onExpired?.();
    const raw = await response.text();
    let data;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      throw new ApiError(
        "The server returned an unexpected response. Check the API address.",
        response.status,
      );
    }
    if (!response.ok) {
      throw new ApiError(
        data?.error || data?.message || `Request failed (${response.status})`,
        response.status,
      );
    }
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error(
      body
        ? "Connection lost. Check your trips or wallet before trying again."
        : "Could not connect to SharedRide. Check your internet connection.",
    );
  } finally {
    clearTimeout(timer);
  }
}

export const get = <T>(path: string) => request<T>(path);
export const post = <T = unknown>(
  path: string,
  body: object = {},
  key?: string,
) => request<T>(path, body, key);

export function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Try again.";
}
