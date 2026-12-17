import { HubConnectionState } from "@microsoft/signalr";

import { WSState } from "@/@types/types.ts";
import { useLogicStore } from "@/stores/logicStore.ts";
import { api, initializeWebsocket, ws } from "@/utils/medrunnerClient.ts";

let reconnect: Promise<void> | undefined;

export function restartWebsocket(): Promise<void> {
    return reconnect ??= renewSessionAndReconnect().finally(() => {
        reconnect = undefined;
    });
}

async function renewSessionAndReconnect(): Promise<void> {
    const logicStore = useLogicStore();
    try {
        logicStore.wsManualReconnect = true;
        await ws?.stop();
        api.auth.tokenManager.invalidateAccessToken();
        await api.auth.tokenManager.getAccessToken("Session renewal");
        if (ws)
            await ws.start();
        else
            await initializeWebsocket();
        if (ws.state === HubConnectionState.Connected)
            logicStore.currentWSState = WSState.HEALTHY;
    }
    finally {
        logicStore.wsManualReconnect = false;
    }
}

export async function stopWebsocket() {
    const logicStore = useLogicStore();

    try {
        logicStore.wsManualReconnect = true;

        await ws.stop();
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    catch (error) {
        throw error;
    }
    finally {
        logicStore.wsManualReconnect = false;
    }
}
