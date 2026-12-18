import { createHttpClient, createHubSession } from "@medrunner/api-sdk";
import { HubConnectionState } from "@microsoft/signalr";

const params = new URLSearchParams(location.search);
export const baseUrl = params.get("api")!;
if (new URL(baseUrl).hostname !== "127.0.0.1")
    throw new Error("Review requires the loopback test host");
export const info = await (await fetch(`${baseUrl}/review/info`)).json();
export const actor = info[params.get("actor") ?? "client"];
export const credentials = { getCredential: async () => ({ kind: "bearer" as const, accessToken: actor.id, generation: 1 }), invalidate() {} };
const http = createHttpClient({ baseUrl, tokenProvider: credentials });
export const api = http.client;
export const apiAdapter = http.adapter;
export const realtimeOptions = { baseUrl, tokenProvider: credentials };
const receivers = new Set<Record<string, (message: { id: string }) => Promise<void>>>();
export function subscribeEmergency(receiver: Record<string, (message: { id: string }) => Promise<void>>) {
    receivers.add(receiver);
    return () => receivers.delete(receiver);
}
export function subscribeHubState() {
    return () => {};
}
export async function notify(name: string, id: string) {
    await Promise.all([...receivers].map(receiver => receiver[name]?.({ id })));
}
export const ws = { state: HubConnectionState.Connected };
export const emergencySession = { stop: async () => {}, dispose: async () => {} };

export async function initializeWebsocket() {}
export function initializeApi() {}

export async function manualLease() {
    const session = createHubSession("IChatHub", realtimeOptions);
    session.register({ typingChanged: async () => {} });
    await session.start();
    await session.hub.watchConversation(info.mission.id, 1);
    await session.hub.reportTyping({ conversationId: info.mission.id, sequence: 2, active: true });
    return session;
}
