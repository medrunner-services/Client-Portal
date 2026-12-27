import type { HttpModels } from "@medrunner/api-sdk";
import type { SyncedSettings } from "@/@types/types.ts";
import type { Page } from "@/utils/functions/apiResponseFunctions";
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { DateFormatingSetting, LocalStorageItems, MessageNotification } from "@/@types/types.ts";

import { useEmergencyStore } from "@/stores/emergencyStore";
import { authResponseFailure } from "@/utils/authDiagnostics";

import { normalizePage, requireBody } from "@/utils/functions/apiResponseFunctions";
import { stopWebsocket } from "@/utils/functions/handleWebsocket.ts";
import { api } from "@/utils/medrunnerClient";
import { beginSession, isCurrentSession, sessionGeneration } from "@/utils/sessionLifecycle";

const rsiUsernameRegex = /.*\/citizens\/([^/]+).*/;

export const useUserStore = defineStore("user", () => {
    const user = ref<HttpModels.Person>({});
    const isAuthenticated = ref(false);
    const isBlocked = ref(false);
    const syncedSettings = ref<SyncedSettings>({
        presenceEnabled: true,
        hideEmergencyRulesModal: false,
        globalNotifications: true,
        emergencyUpdateNotification: true,
        customSoundNotification: false,
        chatMessageNotification: MessageNotification.ALL,
        globalAnalytics: true,
        selectedLanguage: "",
        lastConfirmedWarningId: "",
        dateFormatingPreference: DateFormatingSetting.AUTO,
        shortDateFormatPreference: false,
    });
    const redeemedCodes = ref<HttpModels.RedeemableCode[]>([]);

    const missionCounts = computed(() => {
        const stats = user.value.clientStats?.missions;
        return {
            success: stats?.success ?? 0,
            failed: stats?.failed ?? 0,
            noContact: stats?.noContact ?? 0,
            refused: stats?.refused ?? 0,
            aborted: stats?.aborted ?? 0,
            serverError: stats?.serverError ?? 0,
            canceled: stats?.canceled ?? 0,
        };
    });
    const totalNumberOfEmergencies = computed(() => isAuthenticated.value
        ? Object.values(missionCounts.value).reduce((sum, count) => sum + count, 0)
        : 0);

    async function disconnectUser(): Promise<void> {
        try {
            const response = await fetch(`${import.meta.env.VITE_API_URL}/auth/signout`, { method: "POST", credentials: "include" });
            if (!response.ok)
                throw await authResponseFailure(response);
        }
        finally {
            beginSession();
            isAuthenticated.value = false;
            user.value = {};
            redeemedCodes.value = [];
            isBlocked.value = false;
            useEmergencyStore().resetTrackedEmergency();
            localStorage.removeItem(LocalStorageItems.ACCESS_TOKEN_EXPIRATION);
            localStorage.removeItem(LocalStorageItems.REFRESH_TOKEN_EXPIRATION);
            void stopWebsocket();
        }
    }

    async function linkUser(username: string): Promise<HttpModels.Person> {
        let linkUsername = username;
        if (username.includes("https://robertsspaceindustries.com/citizens/")) {
            linkUsername = username.replace(rsiUsernameRegex, "$1");
        }

        const response = await api.client.link.post({ rsiHandle: linkUsername });

        return requireBody(response);
    }

    async function fetchUser(): Promise<HttpModels.Person> {
        const generation = sessionGeneration();
        const response = await api.client.get();
        if (!isCurrentSession(generation))
            throw new DOMException("Session changed", "AbortError");

        return requireBody(response);
    }

    async function fetchUserBlocklistStatus(): Promise<HttpModels.BlockedResponse> {
        const response = await api.client.blocked.get();

        return requireBody(response);
    }

    async function fetchUserEmergencyHistory(limit: number, paginationToken?: string): Promise<Page<HttpModels.ClientRecord>> {
        const response = await api.client.history.get({ queryParameters: { limit, paginationToken } });

        return normalizePage(response);
    }

    async function fetchUserClientEmergencyHistory(limit: number = 20, paginationToken?: string, ascending?: boolean, status?: number[], startDate?: string, endDate?: string, hasAar?: boolean, hasFeedback?: boolean): Promise<Page<HttpModels.Emergency>> {
        const response = await api.emergency.client.get({ queryParameters: { status, after: startDate ? new Date(startDate) : undefined, before: endDate ? new Date(endDate) : undefined, ascending, limit, paginationToken, hasAar, hasFeedback } });

        return normalizePage(response);
    }

    async function fetchUserApiTokens(): Promise<HttpModels.ApiToken[]> {
        const response = await api.auth.apitokens.get();

        return requireBody(response);
    }

    async function createApiToken(name: string, scopes: string[], expirationDate?: Date): Promise<string> {
        const response = await api.auth.apitokens.post({ name, scopes, expirationDate });

        return requireBody(response);
    }

    async function deleteApiToken(id: string | null | undefined): Promise<void> {
        await api.auth.apitokens.byId(requireBody(id)).delete();
    }

    async function setSettings(settings: Record<string, unknown>): Promise<void> {
        const mergedSettings: Record<string, unknown> = { ...syncedSettings.value, ...settings };

        for (const key in mergedSettings) {
            if (mergedSettings[key] === null) {
                delete mergedSettings[key];
            }
        }

        await api.client.settings.clientportal.put({ settingsBlob: JSON.stringify(mergedSettings) });
    }

    async function deleteAccount(): Promise<void> {
        await api.client.delete();
    }

    async function redeemCode(code: string): Promise<void> {
        await api.code.redeem.byCode(code).post();
    }

    async function fetchUserRedeemedCodes(limit: number, paginationToken?: string): Promise<Page<HttpModels.RedeemableCode>> {
        const response = await api.code.redeemed.get({ queryParameters: { limit, paginationToken } });

        return normalizePage(response);
    }

    return {
        user,
        isAuthenticated,
        isBlocked,
        syncedSettings,
        totalNumberOfEmergencies,
        missionCounts,
        redeemedCodes,
        disconnectUser,
        linkUser,
        fetchUser,
        fetchUserBlocklistStatus,
        fetchUserEmergencyHistory,
        fetchUserClientEmergencyHistory,
        fetchUserApiTokens,
        createApiToken,
        deleteApiToken,
        setSettings,
        deleteAccount,
        redeemCode,
        fetchUserRedeemedCodes,
    };
});
