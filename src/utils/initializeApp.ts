import type { InitializationOutcome } from "@/utils/initializationOutcome";
import { MissionStatus } from "@medrunner/api-sdk";
import { HubConnectionState } from "@microsoft/signalr";
import { WSState } from "@/@types/types.ts";

import { i18n } from "@/i18n";
import { useEmergencyStore } from "@/stores/emergencyStore.ts";
import { useLogicStore } from "@/stores/logicStore.ts";
import { useUserStore } from "@/stores/userStore";
import { showRuntimeFailure } from "@/utils/functions/stringFunctions";
import { initializationFailure } from "@/utils/initializationOutcome";
import { initializeWebsocket, subscribeEmergency, subscribeHubState, ws } from "@/utils/medrunnerClient";

import { isCurrentSession, rejectSession, sessionGeneration } from "@/utils/sessionLifecycle";
import { enablePassiveRecovery } from "@/utils/sessionRecovery";
import {
    initializeAnalytics,
    initializeMedrunnerSettings,
    initializeSettingDarkMode,
    initializeSettingDebugLogger,
    initializeSettingDiscordLinks,
    initializeSettingLanguage,
    initializeSettingNotifications,
    initializeTabChecker,
} from "@/utils/settingsUtils";
import { deploymentCreate } from "@/utils/websocket/deploymentCreate.ts";
import { orgSettingsUpdate } from "@/utils/websocket/orgSettingsUpdate.ts";
import { personUpdate } from "@/utils/websocket/personUpdate.ts";

let disposeAppEvents: (() => void) | undefined;

export async function initializeApp(apiConnected: boolean): Promise<InitializationOutcome> {
    enablePassiveRecovery(false);
    try {
        await initializePortal(apiConnected);
        enablePassiveRecovery(apiConnected);
        return { kind: apiConnected ? "ready" : "signed-out" };
    }
    catch (error) {
        useUserStore().isAuthenticated = false;
        const outcome = initializationFailure(error);
        if (outcome.kind === "signed-out")
            rejectSession();
        return outcome;
    }
}

async function initializePortal(apiConnected: boolean): Promise<void> {
    const userStore = useUserStore();
    const emergencyStore = useEmergencyStore();
    const logicStore = useLogicStore();
    logicStore.errorInitializingApp = "";
    const { availableLocales, locale } = i18n.global;

    initializeTabChecker();
    initializeSettingDarkMode();
    initializeSettingDiscordLinks();
    initializeSettingDebugLogger();

    if (apiConnected) {
        try {
            userStore.user = await userStore.fetchUser();
            userStore.isAuthenticated = true;

            if (userStore.user.clientPortalPreferencesBlob) {
                userStore.syncedSettings = {
                    ...userStore.syncedSettings,
                    ...JSON.parse(userStore.user.clientPortalPreferencesBlob),
                };
            }
        }
        catch (error) {
            throw error;
        }
    }

    if (apiConnected) {
        const blockCheck = await userStore.fetchUserBlocklistStatus();
        userStore.isBlocked = !!blockCheck.blocked;
        try {
            const warning = await userStore.fetchUserClientEmergencyHistory(1, undefined, undefined, [MissionStatus.NoContact]);
            const latest = warning.data[0];
            if (latest?.id && latest.id !== userStore.syncedSettings.lastConfirmedWarningId)
                logicStore.warningNoContactId = latest.id;
        }
        catch (error) {
            if (initializationFailure(error).kind === "signed-out")
                throw error;
            // Optional history enrichment must not block startup.
        }
    }

    locale.value = initializeSettingLanguage(availableLocales);

    if (apiConnected) {
        try {
            await initializeMedrunnerSettings();

            try {
                initializeSettingNotifications();
            }
            catch { /* Optional permission UI. */ }
            try {
                initializeAnalytics();
            }
            catch { /* Optional analytics. */ }
        }
        catch (error: any) {
            throw error;
        }
    }

    if (apiConnected) {
        try {
            await initializeWebsocket();
        }
        catch (error) {
            // Authentication failures still abort establishment; realtime outages are recoverable.
            const outcome = initializationFailure(error);
            if (outcome.kind === "signed-out")
                throw error;
        }
    }

    if (ws && ws.state === HubConnectionState.Connected) {
        disposeAppEvents?.();
        const events = subscribeEmergency({
            personUpdate: async () => { await personUpdate(); },
            orgSettingsUpdate: async () => { await orgSettingsUpdate(); },
            deploymentCreate: async (deployment) => { deploymentCreate(deployment); },
        });
        const generation = sessionGeneration();
        const connection = subscribeHubState(async ({ state }) => {
            if (!isCurrentSession(generation))
                return;
            if (state === HubConnectionState.Connected) {
                logicStore.currentWSState = WSState.HEALTHY;

                userStore.user = await userStore.fetchUser();
                if (userStore.user.clientPortalPreferencesBlob) {
                    userStore.syncedSettings = {
                        ...userStore.syncedSettings,
                        ...JSON.parse(userStore.user.clientPortalPreferencesBlob),
                    };
                }

                if (userStore.user.activeEmergency) {
                    try {
                        emergencyStore.trackedEmergency = await emergencyStore.refreshEmergencyForEvent(userStore.user.activeEmergency);
                    }
                    catch (_error) {
                    // Keep a recovered websocket healthy when its background detail refresh fails.
                    }
                }
            }
            else if (state === HubConnectionState.Reconnecting) {
                logicStore.currentWSState = WSState.RECONNECTING;
            }
            else if (state === HubConnectionState.Disconnected) {
                logicStore.currentWSState = WSState.DISCONNECTED;
            }
        }, showRuntimeFailure);
        disposeAppEvents = () => {
            events();
            connection();
        };
    }
    else if (ws && ws.state === HubConnectionState.Disconnected) {
        logicStore.currentWSState = WSState.DISCONNECTED;
    }
}
