import { ApiFailureError, normalizeApiFailure } from "@medrunner/api-client";
import { HttpError } from "@microsoft/signalr";
import { afterEach, describe, expect, it, vi } from "vitest";

import { clearSessionExpirations, isSessionRejected } from "@/utils/functions/sessionFunctions";

afterEach(() => {
    vi.unstubAllGlobals();
});

/** A session the server no longer accepts must read as signed out, not as a startup failure. */
describe("stale session handling", () => {
    it("recognises a rejected token exchange and a rejected SignalR negotiate", () => {
        const exchange = new ApiFailureError(normalizeApiFailure(new Error("exchange failed"), { status: 401, headers: {}, data: undefined }));

        expect(isSessionRejected(exchange)).toBe(true);
        expect(isSessionRejected(exchange.response)).toBe(true);
        expect(isSessionRejected(new HttpError("Unauthorized", 401))).toBe(true);
    });

    it("keeps reporting every other failure", () => {
        expect(isSessionRejected({ success: false, statusCode: 403 })).toBe(false);
        expect(isSessionRejected({ success: false, statusCode: 500 })).toBe(false);
        expect(isSessionRejected({ success: false, statusCode: undefined, failureKind: "transport" })).toBe(false);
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
