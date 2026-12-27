import type { HubConnection } from "@microsoft/signalr";
import { ApiFailure, createHttpClient, DateOnly, HttpModels } from "@medrunner/api-sdk";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useUserStore } from "@/stores/userStore";
import { authTokenGrant } from "@/utils/authDiagnostics";
import { createOptimisticClientMessage } from "@/utils/functions/chatMessageFunctions";
import { timestampMillis, timestampToDate } from "@/utils/functions/dateTimeFunctions";
import { api, credentials, emergencySession, initializeApi, initializeWebsocket, subscribeEmergency, subscribeHubState } from "@/utils/medrunnerClient";

const transport = vi.hoisted(() => ({
    connections: [] as {
        state: string;
        handlers: Map<string, Set<(...args: unknown[]) => Promise<void>>>;
        start: ReturnType<typeof vi.fn>;
        stop: ReturnType<typeof vi.fn>;
        onreconnected: ReturnType<typeof vi.fn>;
    }[],
}));

// Keep the real SDK's validation/decoding and lifecycle; replace only SignalR's network boundary.
vi.mock("@medrunner/api-sdk", async (original) => {
    const sdk = await original<typeof import("@medrunner/api-sdk")>();
    return {
        ...sdk,
        createHubSession: (name: "IEmergencyHub", options: import("@medrunner/api-sdk").RealtimeOptions) => {
            const handlers = new Map<string, Set<(...args: unknown[]) => Promise<void>>>();
            const connection = {
                state: "Disconnected",
                connectionId: null,
                handlers,
                on: (name: string, handler: (...args: unknown[]) => Promise<void>) => {
                    if (!handlers.has(name))
                        handlers.set(name, new Set());
                    handlers.get(name)!.add(handler);
                },
                off: (name: string, handler: (...args: unknown[]) => Promise<void>) => { handlers.get(name)?.delete(handler); },
                onclose: vi.fn(),
                onreconnecting: vi.fn(),
                onreconnected: vi.fn(),
                start: vi.fn(async () => { connection.state = "Connected"; }),
                stop: vi.fn(async () => { connection.state = "Disconnected"; }),
            };
            transport.connections.push(connection);
            return sdk.createHubSession(name, { ...options, connection: connection as unknown as HubConnection, ownsConnection: true });
        },
    };
});

const grant = {
    accessToken: "fixture-access",
    refreshToken: "fixture-refresh",
    accessTokenExpiration: "2099-01-01T00:00:00.000Z",
    refreshTokenExpiration: "2099-02-01T00:00:00.000Z",
};
let storage: Map<string, string>;
beforeEach(() => {
    setActivePinia(createPinia());
    storage = new Map();
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
    });
});
afterEach(async () => {
    await emergencySession?.dispose();
    vi.unstubAllGlobals();
});

it("shares one cookie renewal across concurrent HTTP requests and hub credentials", async () => {
    let exchanges = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
        expect(init?.credentials).toBe("include");
        if (String(url).endsWith("/auth/exchange")) {
            exchanges++;
            await Promise.resolve();
            return Response.json(grant);
        }
        expect(new Headers(init?.headers).get("Authorization")).toBeNull();
        return Response.json([]);
    }));
    initializeApi("https://api.medrunner.invalid");
    await Promise.all([api.auth.apitokens.get(), api.auth.apitokens.get(), credentials.getCredential("signalr")]);
    expect(exchanges).toBe(1);
    expect(storage.get("accessTokenExpiration")).toBe(grant.accessTokenExpiration);
    await initializeWebsocket();
    expect(transport.connections.at(-1)?.start).toHaveBeenCalledOnce();
});

it("decodes notifications before callbacks and removes registrations on disposal", async () => {
    initializeApi("https://api.medrunner.invalid");
    const received = vi.fn(async () => {});
    const dispose = subscribeEmergency({ emergencyUpdate: received });
    const connection = transport.connections.at(-1)!;
    const event = { id: "emergency", fanOutKey: null };
    await Promise.all([...connection.handlers.get("EmergencyUpdate") ?? []].map(handler => handler(event)));
    expect(received).toHaveBeenCalledOnce();
    dispose();
    expect(connection.handlers.get("EmergencyUpdate")?.size).toBe(0);
    subscribeEmergency({ emergencyUpdate: received });
    await emergencySession.dispose();
    expect([...connection.handlers.values()].every(handlers => handlers.size === 0)).toBe(true);
    expect(connection.stop).toHaveBeenCalledOnce();
});

it("decodes sign-in expiration instants before session initialization", async () => {
    const decoded = await authTokenGrant(Response.json(grant));
    expect(decoded.accessTokenExpiration).toBeInstanceOf(Date);
    expect(decoded.refreshTokenExpiration?.toISOString()).toBe(grant.refreshTokenExpiration);
});

it("keeps native dates and explicit counter projections through Vue state", () => {
    const { adapter } = createHttpClient({ baseUrl: "https://api.medrunner.invalid" });
    const person = adapter.getParseNodeFactory().getRootParseNode("application/json", new TextEncoder().encode(JSON.stringify({
        id: "person",
        created: "2026-12-17T00:00:00Z",
        updated: "2026-12-17T00:00:01Z",
        clientStats: { missions: { success: 2, failed: 1, aborted: 3 } },
    })).buffer).getObjectValue(HttpModels.createPersonFromDiscriminatorValue);
    const store = useUserStore();
    store.user = person;
    store.isAuthenticated = true;
    expect(store.user.created).toBeInstanceOf(Date);
    expect(store.totalNumberOfEmergencies).toBe(6);
    expect(Object.keys(store.missionCounts)).not.toContain("backingStore");
    expect(timestampMillis(store.user.updated)).toBeGreaterThan(timestampMillis(store.user.created));
    expect(timestampToDate(null)).toBe("");
    const calendarDate = DateOnly.parse("2026-12-17");
    expect(calendarDate.toString()).toBe("2026-12-17");
    const optimistic = createOptimisticClientMessage({ timestamp: store.user.created, contents: "help", senderId: "person", emergencyId: "emergency" });
    expect(optimistic.created).toBeInstanceOf(Date);
});

it("clears local session state and disposes realtime even when sign-out is rejected", async () => {
    storage.set("accessTokenExpiration", grant.accessTokenExpiration);
    storage.set("refreshTokenExpiration", grant.refreshTokenExpiration);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ status: 503, title: "Unavailable" }, { status: 503 })));
    initializeApi("https://api.medrunner.invalid");
    const store = useUserStore();
    store.isAuthenticated = true;
    await expect(store.disconnectUser()).rejects.toMatchObject({ kind: "http", status: 503 });
    expect(store.isAuthenticated).toBe(false);
    expect(storage.size).toBe(0);
    expect(transport.connections.at(-1)?.stop).toHaveBeenCalledOnce();
});

it("sends generated mutation requests and retains terminal server diagnostics", async () => {
    storage.set("accessTokenExpiration", grant.accessTokenExpiration);
    const fetch = vi.fn(async () => Response.json({ status: 503, title: "Unavailable" }, {
        status: 503,
        headers: { "X-Request-ID": "mutation-attempt" },
    }));
    vi.stubGlobal("fetch", fetch);
    initializeApi("https://api.medrunner.invalid");
    const user = useUserStore();
    const emergency = useEmergencyStore();
    const operations = [
        () => user.linkUser("Citizen"),
        () => user.createApiToken("Test", ["client:read"]),
        () => user.deleteApiToken("token"),
        () => user.setSettings({ presenceEnabled: true }),
        () => user.deleteAccount(),
        () => user.redeemCode("CODE"),
        () => emergency.createEmergency({ locationId: "location", threatLevel: 1, rsiHandle: null }),
        () => emergency.cancelEmergency("emergency", 1),
        () => emergency.rateCompletedEmergency("emergency", 1),
        () => emergency.sendEmergencyMessage({ emergencyId: "emergency", contents: "help" }),
        () => emergency.updateEmergencyMessage("message", "edited"),
        () => emergency.deleteEmergencyMessage("message"),
    ];
    for (const operation of operations) {
        await expect(operation()).rejects.toMatchObject({ kind: "http", status: 503, requestId: "mutation-attempt" });
    }
    expect(fetch).toHaveBeenCalledTimes(operations.length);
});

it.each(["sync", "async"])("reports %s reconnect failures and removes its state listener", async (kind) => {
    initializeApi("https://api.medrunner.invalid");
    const failure = new ApiFailure("http", "Client_Get", { status: 503, headers: new Headers({ "X-Request-ID": "reconnect-attempt" }) });
    const report = vi.fn();
    const observer = vi.fn(() => {
        if (kind === "sync")
            throw failure;
        return Promise.reject(failure);
    });
    const dispose = subscribeHubState(observer, report);
    const reconnect = transport.connections.at(-1)!.onreconnected.mock.calls[0][0];
    reconnect("connection");
    await vi.waitFor(() => expect(report).toHaveBeenCalledWith(failure));
    expect(failure.requestId).toBe("reconnect-attempt");
    dispose();
    reconnect("replacement");
    expect(observer).toHaveBeenCalledOnce();
});

it("does not report an obsolete reconnect failure after disposal", async () => {
    initializeApi("https://api.medrunner.invalid");
    let reject!: (error: Error) => void;
    const pending = new Promise<void>((_resolve, fail) => {
        reject = fail;
    });
    const report = vi.fn();
    const dispose = subscribeHubState(() => pending, report);
    transport.connections.at(-1)!.onreconnected.mock.calls[0][0]("connection");
    dispose();
    reject(new Error("Obsolete session"));
    await pending.catch(() => {});
    await Promise.resolve();
    expect(report).not.toHaveBeenCalled();
});
