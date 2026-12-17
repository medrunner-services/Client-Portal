import { LocalStorageItems } from "@/@types/types.ts";

/**
 * True when the API rejected the stored browser session itself (HTTP 401).
 *
 * The portal decides at startup whether a session exists from the refresh-token expiration in
 * localStorage, not from the HttpOnly cookies. When the server no longer accepts those cookies
 * (e.g. sessions invalidated by a backend migration or key rotation) every authenticated call,
 * the SignalR negotiate and the `/auth/exchange` renewal all fail with 401. That is an ordinary
 * signed-out state, not an initialization fault, and must not surface as an error banner.
 *
 * Works for SDK ApiFailure.status and SignalR HttpError.statusCode.
 */
export function isSessionRejected(error: unknown): boolean {
    if (typeof error !== "object" || error === null)
        return false;
    return ("status" in error && error.status === 401) || ("statusCode" in error && error.statusCode === 401);
}

/**
 * Forgets the locally recorded session so the next load starts signed out.
 *
 * The SDK only clears these keys when a request is retried after a 401; when the access token has
 * already expired it goes straight to `/auth/exchange` and leaves them in place, so a reload would
 * repeat the same failing startup. Clearing them here breaks that loop.
 */
export function clearSessionExpirations(): void {
    localStorage.removeItem(LocalStorageItems.ACCESS_TOKEN_EXPIRATION);
    localStorage.removeItem(LocalStorageItems.REFRESH_TOKEN_EXPIRATION);
}
