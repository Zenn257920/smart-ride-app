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
  if (error instanceof ApiError) {
    const { status, message: detail } = error;
    if (status === 429)
      return "Too many attempts. Wait a minute and try again.";
    if (status >= 500 || status < 400)
      return "SharedRide is temporarily unavailable. Please try again later.";
    if (/invalid.*(password|credentials)|incorrect password/i.test(detail))
      return "Check your email or phone number and password.";
    if (/insufficient|not enough.*balance/i.test(detail))
      return "Your wallet balance is too low. Top up and try again.";
    if (/^(unauthorized|forbidden)$/i.test(detail))
      return "Please sign in again to continue.";
    // Preserve readable validation messages, including Myanmar script.
    if (
      /^[\p{L}\p{N}][^{}<>_[\]\\\r\n]{1,179}$/u.test(detail) &&
      !/request failed|error:|exception|json|https?:|sql|undefined|null/i.test(
        detail,
      )
    )
      return detail;
    if (status === 409)
      return "This has changed. Refresh and check the latest details.";
    return "We couldn’t complete that request. Check the details and try again.";
  }
  if (
    error instanceof TypeError ||
    (error instanceof Error &&
      /exception|https?:|error:|\n|[{}]|location request/i.test(error.message))
  )
    return "Something went wrong. Please try again.";
  return error instanceof Error
    ? error.message
    : "Something went wrong. Try again.";
}
