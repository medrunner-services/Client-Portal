import type { DecodedHubContracts, HubStateChange } from "@medrunner/api-sdk";
import { cookieSession, createHttpClient, createHubSession, createTokenExchange, normalizeFailure } from "@medrunner/api-sdk";
import { browserCookieExpiryStore } from "@medrunner/api-sdk/browser";
import { beginSession, isCurrentSession, sessionGeneration } from "@/utils/sessionLifecycle";
import { recoverSessionFailure } from "@/utils/sessionRecovery";

export let api: ReturnType<typeof createHttpClient>["client"];
export let apiAdapter: ReturnType<typeof createHttpClient>["adapter"];
export let credentials: ReturnType<typeof cookieSession>;
export let realtimeOptions: { baseUrl: string; tokenProvider: ReturnType<typeof cookieSession> };
export let emergencySession: ReturnType<typeof createHubSession<"IEmergencyHub">>;
export let ws: ReturnType<typeof createHubSession<"IEmergencyHub">>["connection"];
type Receiver = DecodedHubContracts.IEmergencyReceiver;
async function ignoreNotification() {}
const ignoredNotifications: Receiver = {
    emergencyCreate: ignoreNotification,
    emergencyUpdate: ignoreNotification,
    emergencyDelete: ignoreNotification,
    teamCreate: ignoreNotification,
    teamUpdate: ignoreNotification,
    teamDelete: ignoreNotification,
    personCreate: ignoreNotification,
    personUpdate: ignoreNotification,
    personDelete: ignoreNotification,
    chatMessageCreate: ignoreNotification,
    chatMessageUpdate: ignoreNotification,
    chatMessageDelete: ignoreNotification,
    orgSettingsCreate: ignoreNotification,
    orgSettingsUpdate: ignoreNotification,
    orgSettingsDelete: ignoreNotification,
    deploymentCreate: ignoreNotification,
};

/** Each component owns an SDK registration and its exact disposal operation. */
export function subscribeEmergency(receiver: Partial<Receiver>): () => void {
    const generation = sessionGeneration();
    const guarded = Object.fromEntries(Object.entries(receiver).map(([name, callback]) => [name, (...args: unknown[]) => {
        if (isCurrentSession(generation))
            return (callback as (...values: unknown[]) => unknown)(...args);
    }]));
    const registration = emergencySession.register({ ...ignoredNotifications, ...guarded });
    return () => registration.dispose();
}
export function subscribeHubState(observer: (event: HubStateChange) => void | Promise<void>, onError: (error: unknown) => void): () => void {
    let active = true;
    const generation = sessionGeneration();
    const report = (error: unknown) => {
        if (active && isCurrentSession(generation))
            onError(error);
    };
    const subscription = emergencySession.subscribe((event) => {
        if (!isCurrentSession(generation))
            return;
        try {
            void Promise.resolve(observer(event)).catch(report);
        }
        catch (error) {
            report(error);
        }
    });
    return () => {
        active = false;
        subscription.dispose();
    };
}

export function initializeApi(baseUrl: string = import.meta.env.VITE_API_URL) {
    beginSession();
    void emergencySession?.dispose();
    const sessionFetch: typeof fetch = async (...args) => {
        const generation = sessionGeneration();
        const response = await fetch(...args);
        if (!isCurrentSession(generation))
            throw new DOMException("Session changed", "AbortError");
        return response;
    };
    credentials = cookieSession({ exchange: createTokenExchange({ baseUrl, credentials: "include", fetch: sessionFetch }), store: browserCookieExpiryStore(), onRenewalFailure: error => console.warn(normalizeFailure(error, { operationId: "Auth_ExchangeToken" }).toLogRecord()) });
    const getCredential = credentials.getCredential.bind(credentials);
    credentials.getCredential = async (source, signal) => {
        const generation = sessionGeneration();
        try {
            return await getCredential(source, signal);
        }
        catch (error) {
            recoverSessionFailure(error, generation);
            throw error;
        }
    };
    const http = createHttpClient({ baseUrl, credentials: "include", tokenProvider: credentials, fetch: sessionFetch, onFailure: (failure) => {
        recoverSessionFailure(failure);
    } });
    api = http.client;
    apiAdapter = http.adapter;
    realtimeOptions = { baseUrl, tokenProvider: credentials };
    emergencySession = createHubSession("IEmergencyHub", realtimeOptions);
    ws = emergencySession.connection;
}

export async function initializeWebsocket() {
    await emergencySession.start();
}
