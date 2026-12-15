import type { Deployment } from "@medrunner/api-client";
import { MissionStatus } from "@medrunner/api-client";
import { HubConnectionState } from "@microsoft/signalr";
import { WSState } from "@/@types/types.ts";

import { i18n } from "@/i18n";
import { useEmergencyStore } from "@/stores/emergencyStore.ts";
import { useLogicStore } from "@/stores/logicStore.ts";
import { useUserStore } from "@/stores/userStore";
import { presentFailure, runtimeFailure } from "@/utils/errorDiagnostics";
import { clearSessionExpirations, isSessionRejected } from "@/utils/functions/sessionFunctions.ts";
import { showRuntimeFailure } from "@/utils/functions/stringFunctions";
import { errorPresentation } from "@/utils/functions/stringFunctions.ts";
import { ws } from "@/utils/medrunnerClient";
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

export async function initializeApp(apiConnected: boolean): Promise<void> {
    const userStore = useUserStore();
    const emergencyStore = useEmergencyStore();
    const logicStore = useLogicStore();
    logicStore.errorInitializingApp = "";
    const { availableLocales, locale, t } = i18n.global;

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
            if (isSessionRejected(error)) {
                // A stale session (e.g. issued before a backend migration) is a signed-out state:
                // forget it and fall through to the login screen without an error banner.
                clearSessionExpirations();
                return;
            }
            const failure = presentFailure(error, t("error_appInitialization", { error: "[fetchUser]" }));
            if (failure && typeof failure !== "string")
                runtimeFailure.value = failure;
            return;
        }

        try {
            const blockCheck = await userStore.fetchUserBlocklistStatus();
            if (blockCheck.blocked)
                userStore.isBlocked = true;
        }
        catch (error: any) {
            logicStore.errorInitializingApp = errorPresentation(error, t("error_appInitialization", { error: "[blockCheck]" }));
        }

        try {
            const lastConfirmedEmergencyWarning = userStore.syncedSettings.lastConfirmedWarningId;
            const warningEmergency = await userStore.fetchUserClientEmergencyHistory(1, undefined, undefined, [MissionStatus.NO_CONTACT]);

            if (
                warningEmergency.data.length > 0
                && warningEmergency.data[0].id !== lastConfirmedEmergencyWarning
            ) {
                logicStore.warningNoContactId = warningEmergency.data[0].id;
            }
        }
        catch (_e) {
            showRuntimeFailure(_e);
            return;
        }
    }

    locale.value = initializeSettingLanguage(availableLocales);

    if (apiConnected) {
        try {
            await initializeMedrunnerSettings();

            initializeSettingNotifications();
            initializeAnalytics();
        }
        catch (error: any) {
            logicStore.errorInitializingApp = errorPresentation(error, t("error_appInitialization", { error: "[initializeSettings]" }));
        }
    }

    if (ws && ws.state === HubConnectionState.Connected) {
        ws.on("PersonUpdate", async () => {
            await personUpdate();
        });

        ws.on("OrgSettingsUpdate", async () => {
            await orgSettingsUpdate();
        });

        ws.on("DeploymentCreate", (newDeployment: Deployment) => {
            deploymentCreate(newDeployment);
        });

        ws.onreconnected(async () => {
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
        });

        ws.onreconnecting((error) => {
            if (error) {
                logicStore.currentWSState = WSState.RECONNECTING;
            }
        });

        ws.onclose(() => {
            logicStore.currentWSState = WSState.DISCONNECTED;
        });
    }
    else if (ws && ws.state === HubConnectionState.Disconnected) {
        logicStore.currentWSState = WSState.DISCONNECTED;
    }
}
