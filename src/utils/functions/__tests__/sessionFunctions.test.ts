import { ApiFailure } from "@medrunner/api-sdk";
import { HttpError } from "@microsoft/signalr";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AlertColors } from "@/@types/types";
import { useAlertStore } from "@/stores/alertStore";
import { clearSessionExpirations, hasUsableSession, isSessionRejected } from "@/utils/functions/sessionFunctions";
import { initializationFailure, requireReadySession } from "@/utils/initializationOutcome";

import { beginSession, configureSessionRecovery, isCurrentSession, rejectSession, sessionGeneration } from "@/utils/sessionLifecycle";

afterEach(() => {
    vi.unstubAllGlobals();
});

/** A session the server no longer accepts must read as signed out, not as a startup failure. */
describe("stale session handling", () => {
    it("recognises a rejected token exchange and a rejected SignalR negotiate", () => {
        const exchange = new ApiFailure("http", "Auth_ExchangeToken", { status: 401 });

        expect(isSessionRejected(exchange)).toBe(true);
        expect(isSessionRejected(new HttpError("Unauthorized", 401))).toBe(true);
    });

    it.each([400, 401, 404])("recognises exchange rejection %s", (status) => {
        expect(isSessionRejected(new ApiFailure("http", "Auth_ExchangeToken", { status }))).toBe(true);
    });

    it.each([
        { status: 400, operationId: "Client_Get" },
        { status: 404, operationId: "Client_Get" },
        { status: 400 },
        { status: 403, operationId: "Auth_ExchangeToken" },
        { status: 401, kind: "transport" },
        { status: 401, kind: "cancelled" },
        { status: 401, kind: "contract" },
    ])("preserves non-session failure %j", (error) => {
        expect(isSessionRejected(error)).toBe(false);
    });

    it("keeps reporting every other failure", () => {
        expect(isSessionRejected({ status: 403 })).toBe(false);
        expect(isSessionRejected({ status: 500 })).toBe(false);
        expect(isSessionRejected({ status: undefined, kind: "transport" })).toBe(false);
        expect(isSessionRejected(new Error("401"))).toBe(false);
        expect(isSessionRejected(undefined)).toBe(false);
    });

    it("forgets the stored session so a reload starts signed out", () => {
        const store = new Map([["accessTokenExpiration", "2099-01-01T00:00:00Z"], ["refreshTokenExpiration", "2099-01-01T00:00:00Z"], ["other", "kept"]]);
        vi.stubGlobal("localStorage", { removeItem: (key: string) => store.delete(key) });

        clearSessionExpirations();

        expect([...store.keys()]).toEqual(["other"]);
    });
});

it("coalesces rejection and never rejects a newer session", () => {
    const cleanup = vi.fn();
    configureSessionRecovery(cleanup);
    const old = beginSession();
    expect(isCurrentSession(old)).toBe(true);
    expect(rejectSession(old)).toBe(true);
    expect(isCurrentSession(old)).toBe(false);
    expect(rejectSession(old)).toBe(false);
    const fresh = beginSession();
    expect(rejectSession(old)).toBe(false);
    expect(sessionGeneration()).toBe(fresh);
    expect(cleanup).toHaveBeenCalledOnce();
});
it.each([
    [new ApiFailure("http", "Auth_ExchangeToken", { status: 400 }), "signed-out"],
    [new ApiFailure("transport", "Client_Get"), "retryable-failure"],
    [new ApiFailure("http", "Client_Get", { status: 503 }), "retryable-failure"],
    [new ApiFailure("contract", "Client_Get"), "fatal-failure"],
])("preserves original initialization failure %j", (error, kind) => {
    expect(initializationFailure(error)).toEqual({ kind, error });
});

it.each([null, "invalid", "2000-01-01T00:00:00Z"])("does not initialize authenticated startup for %s", (expiration) => {
    expect(hasUsableSession(expiration)).toBe(false);
});
it("allows a session hint without treating it as authentication", () => {
    expect(hasUsableSession("2099-01-01T00:00:00Z")).toBe(true);
});
it.each(["signed-out", "retryable-failure", "fatal-failure"] as const)("keeps explicit %s failures for the login toast", (kind) => {
    const error = new ApiFailure("http", "Auth_ExchangeToken", { status: 401, headers: new Headers({ "X-Request-ID": "signin-failed" }) });
    let received: unknown;
    try {
        requireReadySession({ kind, error });
    }
    catch (failure) {
        received = failure;
    }
    expect(received).toBe(error);
    expect(error.requestId).toBe("signin-failed");
});
it("accepts a successfully established explicit session", () => {
    expect(() => requireReadySession({ kind: "ready" })).not.toThrow();
});

it("does not replace the expiration toast with a suppressed duplicate error", () => {
    vi.useFakeTimers();
    try {
        setActivePinia(createPinia());
        const alert = useAlertStore();
        alert.newAlert(AlertColors.YELLOW, "Please sign in again");
        alert.newAlert(AlertColors.RED, "");
        expect(alert.message).toBe("Please sign in again");
        expect(alert.color).toBe(AlertColors.YELLOW);
        alert.closeAlert();
    }
    finally {
        vi.useRealTimers();
    }
});
