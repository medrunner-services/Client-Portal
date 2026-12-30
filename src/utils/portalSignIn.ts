import { clearSessionExpirations } from "@/utils/functions/sessionFunctions";

const verifierKey = "portalSignInVerifier";
let callback: { handoff: string | null; error: string | null } | undefined;

export const portalApiAuthEnabled = import.meta.env.VITE_API_AUTH_ENABLED === "true";

function base64Url(bytes: Uint8Array): string {
    return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function startPortalSignIn(provider: "discord" | "cid", returnPath: unknown): Promise<void> {
    const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
    sessionStorage.setItem(verifierKey, verifier);
    clearSessionExpirations();

    // A top-level form POST lets the API read the browser's Origin and set its OAuth correlation cookie.
    const form = document.createElement("form");
    form.method = "POST";
    form.action = `${import.meta.env.VITE_API_URL}/auth/start/${provider}`;
    for (const [name, value] of Object.entries({ challenge, returnPath: typeof returnPath === "string" ? returnPath : "/" })) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.append(input);
    }
    document.body.append(form);
    form.submit();
}

export function capturePortalSignIn(): void {
    const url = new URL(window.location.href);
    if (url.pathname !== "/auth")
        return;

    const fragment = new URLSearchParams(url.hash.slice(1));
    if (!fragment.has("handoff") && !fragment.has("authError"))
        return;

    callback = { handoff: fragment.get("handoff"), error: fragment.get("authError") };
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
}

export function takePortalSignIn() {
    const result = callback;
    callback = undefined;
    if (!result)
        return;

    const verifier = sessionStorage.getItem(verifierKey);
    sessionStorage.removeItem(verifierKey);
    return { ...result, verifier };
}

export async function redeemPortalSignIn(handoff: string, verifier: string): Promise<Response> {
    return fetch(`${import.meta.env.VITE_API_URL}/auth/complete`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handoff, verifier }),
    });
}

export async function portalSessionGrant(response: Response) {
    const { returnPath, accessTokenExpiration, refreshTokenExpiration } = await response.json() as Record<string, unknown>;
    const access = typeof accessTokenExpiration === "string" ? Date.parse(accessTokenExpiration) : Number.NaN;
    const refresh = typeof refreshTokenExpiration === "string" ? Date.parse(refreshTokenExpiration) : Number.NaN;
    if (
        typeof returnPath !== "string" || !returnPath.startsWith("/") || returnPath.startsWith("//")
        || new URL(returnPath, window.location.origin).origin !== window.location.origin
        || !Number.isFinite(access) || (refreshTokenExpiration !== null && !Number.isFinite(refresh))
    ) {
        throw new TypeError("Invalid portal session grant");
    }

    return {
        returnPath,
        accessTokenExpiration: new Date(access),
        refreshTokenExpiration: refreshTokenExpiration === null ? null : new Date(refresh),
    };
}
