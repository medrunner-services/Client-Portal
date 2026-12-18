import type { DecodedHubContracts, HubStateChange } from "@medrunner/api-sdk";
import { cookieSession, createHttpClient, createHubSession, createTokenExchange } from "@medrunner/api-sdk";
import { browserCookieExpiryStore } from "@medrunner/api-sdk/browser";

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
    const registration = emergencySession.register({ ...ignoredNotifications, ...receiver });
    return () => registration.dispose();
}
export function subscribeHubState(observer: (event: HubStateChange) => void | Promise<void>, onError: (error: unknown) => void): () => void {
    let active = true;
    const report = (error: unknown) => {
        if (active)
            onError(error);
    };
    const subscription = emergencySession.subscribe((event) => {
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
    void emergencySession?.dispose();
    credentials = cookieSession({ exchange: createTokenExchange({ baseUrl, credentials: "include" }), store: browserCookieExpiryStore() });
    const http = createHttpClient({ baseUrl, credentials: "include", tokenProvider: credentials });
    api = http.client;
    apiAdapter = http.adapter;
    realtimeOptions = { baseUrl, tokenProvider: credentials };
    emergencySession = createHubSession("IEmergencyHub", realtimeOptions);
    ws = emergencySession.connection;
}

export async function initializeWebsocket() {
    await emergencySession.start();
}
