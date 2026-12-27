import { LocalStorageItems } from "@/@types/types.ts";

/** Classify rejected sessions at authenticated boundaries, including legacy exchange responses. */
export function isSessionRejected(error: unknown): boolean {
    if (typeof error !== "object" || error === null)
        return false;
    if ("kind" in error && error.kind !== "http")
        return false;
    const status = "status" in error ? error.status : "statusCode" in error ? error.statusCode : undefined;
    return status === 401
        || ((status === 400 || status === 404) && "operationId" in error && error.operationId === "Auth_ExchangeToken");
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

/** Expiration metadata is only a hint to attempt session establishment. */
export function hasUsableSession(expiration: string | null, now = Date.now()): boolean {
    return expiration !== null && new Date(expiration).getTime() > now;
}

/** Acquisition failed temporarily; a still-valid lease is handled by the SDK before this boundary. */
export function isSessionUnavailable(error: unknown): boolean {
    if (typeof error !== "object" || error === null || !("operationId" in error) || error.operationId !== "Auth_ExchangeToken")
        return false;
    const failure = error as { kind?: string; status?: number };
    return failure.kind === "transport" || failure.status === 408 || failure.status === 429 || (failure.status !== undefined && failure.status >= 500);
}
