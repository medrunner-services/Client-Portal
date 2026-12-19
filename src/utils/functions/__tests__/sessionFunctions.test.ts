import { ApiFailure } from "@medrunner/api-sdk";
import { HttpError } from "@microsoft/signalr";
import { afterEach, describe, expect, it, vi } from "vitest";

import { clearSessionExpirations, isSessionRejected } from "@/utils/functions/sessionFunctions";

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
