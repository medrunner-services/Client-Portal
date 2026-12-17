<script setup lang="ts">
import type { ErrorPresentation } from "@/utils/errorDiagnostics";

import { ref } from "vue";
import { useI18n } from "vue-i18n";

import { useRoute } from "vue-router";
import { AlertColors, DateFormatingSetting, LocalStorageItems, MessageNotification } from "@/@types/types.ts";
import GlobalButton from "@/components/utils/GlobalButton.vue";
import GlobalCard from "@/components/utils/GlobalCard.vue";
import GlobalErrorText from "@/components/utils/GlobalErrorText.vue";
import GlobalSelectInput from "@/components/utils/GlobalSelectInput.vue";
import GlobalToggle from "@/components/utils/GlobalToggle.vue";
import { useAlertStore } from "@/stores/alertStore.ts";
import { useLogicStore } from "@/stores/logicStore";
import { useUserStore } from "@/stores/userStore";
import { handleDarkModeUpdate } from "@/utils/functions/settingsFunctions.ts";
import { errorPresentation } from "@/utils/functions/stringFunctions.ts";

const { t } = useI18n();
const logicStore = useLogicStore();
const userStore = useUserStore();
const alertStore = useAlertStore();
const route = useRoute();

const updateNotificationError = ref<ErrorPresentation>("");
const updateDateTimeFormatingError = ref<ErrorPresentation>("");
const resetSettingsError = ref<ErrorPresentation>("");
const isResettingSettings = ref(false);

async function updateGlobalNotificationPerms(): Promise<void> {
    updateNotificationError.value = "";
    let newNotificationState = false;

    if (!logicStore.isNotificationGranted) {
        if ("Notification" in window && Notification.permission === "granted") {
            newNotificationState = true;
        }
        else if ("Notification" in window) {
            try {
                const permission = await Notification.requestPermission();

                if (permission === "granted") {
                    newNotificationState = true;
                }
                else {
                    logicStore.isNotificationGranted = false;
                    updateNotificationError.value = t("error_notificationPermissions");
                }
            }
            catch (error: any) {
                logicStore.isNotificationGranted = false;
                updateNotificationError.value = errorPresentation(error);
            }
        }
    }

    if (!updateNotificationError.value) {
        try {
            await userStore.setSettings({ globalNotifications: newNotificationState });
        }
        catch (error: any) {
            logicStore.isNotificationGranted = !newNotificationState;
            updateNotificationError.value = errorPresentation(error);
        }
    }
}

async function updateCustomSoundNotification() {
    updateNotificationError.value = "";
    try {
        await userStore.setSettings({ customSoundNotification: !userStore.syncedSettings.customSoundNotification });
    }
    catch (error: any) {
        userStore.syncedSettings.customSoundNotification = !userStore.syncedSettings.customSoundNotification;
        updateNotificationError.value = errorPresentation(error);
    }
}

async function updateEmergencyUpdateNotification() {
    updateNotificationError.value = "";
    try {
        await userStore.setSettings({ emergencyUpdateNotification: !userStore.syncedSettings.emergencyUpdateNotification });
    }
    catch (error: any) {
        userStore.syncedSettings.emergencyUpdateNotification = !userStore.syncedSettings.emergencyUpdateNotification;
        updateNotificationError.value = errorPresentation(error);
    }
}

async function updateMessageNotification() {
    updateNotificationError.value = "";
    try {
        await userStore.setSettings({ chatMessageNotification: userStore.syncedSettings.chatMessageNotification });
    }
    catch (error: any) {
        updateNotificationError.value = errorPresentation(error);
    }
}

async function updateHourFormatingPreference() {
    updateDateTimeFormatingError.value = "";
    try {
        updateDateTimeFormatingError.value = "";
        await userStore.setSettings({ hour12FormatingPreference: userStore.syncedSettings.hour12FormatingPreference });
    }
    catch (error: any) {
        updateDateTimeFormatingError.value = errorPresentation(error);
    }
}

async function updateDateFormatingPreference() {
    updateDateTimeFormatingError.value = "";
    try {
        updateDateTimeFormatingError.value = "";
        await userStore.setSettings({ dateFormatingPreference: userStore.syncedSettings.dateFormatingPreference });
    }
    catch (error: any) {
        updateDateTimeFormatingError.value = errorPresentation(error);
    }
}

async function updateShortDateFormatPreference() {
    updateDateTimeFormatingError.value = "";
    try {
        await userStore.setSettings({ shortDateFormatPreference: !userStore.syncedSettings.shortDateFormatPreference });
    }
    catch (error: any) {
        userStore.syncedSettings.shortDateFormatPreference = !userStore.syncedSettings.shortDateFormatPreference;
        updateDateTimeFormatingError.value = errorPresentation(error);
    }
}

function updateDarkMode(): void {
    if (logicStore.darkMode) {
        handleDarkModeUpdate(false);
        localStorage.setItem(LocalStorageItems.DARK_MODE, "false");
    }
    else {
        handleDarkModeUpdate(true);
        localStorage.setItem(LocalStorageItems.DARK_MODE, "true");
    }
}

function updateDiscordOpen(): void {
    if (logicStore.isDiscordOpenWeb) {
        logicStore.isDiscordOpenWeb = false;
        localStorage.setItem(LocalStorageItems.IS_DISCORD_OPEN_WEB, "false");
    }
    else {
        logicStore.isDiscordOpenWeb = true;
        localStorage.setItem(LocalStorageItems.IS_DISCORD_OPEN_WEB, "true");
    }
}

async function updateAnalytics(): Promise<void> {
    updateNotificationError.value = "";
    let newAnalyticsState = true;

    if (userStore.syncedSettings.globalAnalytics)
        newAnalyticsState = false;

    try {
        await userStore.setSettings({ globalAnalytics: newAnalyticsState });
    }
    catch (error: any) {
        userStore.syncedSettings.globalAnalytics = !newAnalyticsState;
        updateNotificationError.value = errorPresentation(error);
    }

    alertStore.newAlert(AlertColors.BLUE, t("user_analyticsUpdatedNotification"));
}

function updateDebugLogger(): void {
    if (logicStore.isDebugLoggerEnabled) {
        logicStore.isDebugLoggerEnabled = false;
        localStorage.setItem(LocalStorageItems.IS_DEBUG_LOGGER_ENABLED, "false");
    }
    else {
        logicStore.isDebugLoggerEnabled = true;
        localStorage.setItem(LocalStorageItems.IS_DEBUG_LOGGER_ENABLED, "true");
    }
}

async function updatePresence() {
    updateNotificationError.value = "";
    const enabled = !userStore.syncedSettings.presenceEnabled;
    userStore.syncedSettings.presenceEnabled = enabled;
    try {
        await userStore.setSettings({ presenceEnabled: enabled });
    }
    catch (error: unknown) {
        updateNotificationError.value = errorPresentation(error);
    }
}

async function resetSettings() {
    resetSettingsError.value = "";
    isResettingSettings.value = true;

    try {
        if (userStore.isAuthenticated) {
            await userStore.setSettings({
                globalNotifications: null,
                customSoundNotification: null,
                emergencyUpdateNotification: null,
                chatMessageNotification: null,
                globalAnalytics: null,
                presenceEnabled: null,
                hour12FormatingPreference: null,
                dateFormatingPreference: null,
                shortDateFormatPreference: null,
            });
        }
        userStore.syncedSettings.presenceEnabled = true;
    }
    catch (error: any) {
        resetSettingsError.value = errorPresentation(error);
    }
    finally {
        logicStore.isNotificationGranted = "Notification" in window && Notification.permission === "granted";
        userStore.syncedSettings.customSoundNotification = true;
        userStore.syncedSettings.emergencyUpdateNotification = true;
        userStore.syncedSettings.chatMessageNotification = MessageNotification.ALL;
        userStore.syncedSettings.globalAnalytics = true;
        userStore.syncedSettings.hour12FormatingPreference = undefined;
        userStore.syncedSettings.dateFormatingPreference = DateFormatingSetting.AUTO;
        userStore.syncedSettings.shortDateFormatPreference = false;
        logicStore.darkMode = window.matchMedia("(prefers-color-scheme: dark)").matches;
        logicStore.isDiscordOpenWeb = false;
        logicStore.isDebugLoggerEnabled = false;

        localStorage.removeItem(LocalStorageItems.DARK_MODE);
        localStorage.removeItem(LocalStorageItems.IS_DISCORD_OPEN_WEB);
        localStorage.removeItem(LocalStorageItems.IS_DEBUG_LOGGER_ENABLED);

        if (logicStore.darkMode) {
            document.documentElement.classList.add("dark");
        }
        else {
            document.documentElement.classList.remove("dark");
        }

        isResettingSettings.value = false;
    }
}
</script>

<template>
    <div>
        <div class="min-h-11">
            <h2 class="font-Mohave text-2xl font-semibold uppercase">
                {{ t("user_settings") }}
            </h2>
        </div>

        <GlobalCard class="mt-4 flex flex-col items-center justify-center">
            <div class="w-full">
                <div v-if="route.name !== 'login'">
                    <GlobalToggle
                        v-model="logicStore.isNotificationGranted"
                        :helper="t('user_helperNotificationSetting')"
                        side="right"
                        @input-click="updateGlobalNotificationPerms()"
                    >
                        {{ t("user_notificationSetting") }}
                    </GlobalToggle>
                    <GlobalErrorText
                        v-if="updateNotificationError"
                        :text="updateNotificationError"
                        :icon="false"
                        class="mt-2 text-sm font-semibold"
                    />

                    <div
                        class="
                            ml-4
                            md:ml-8
                        "
                    >
                        <GlobalToggle
                            v-model="userStore.syncedSettings.emergencyUpdateNotification"
                            :disabled="!logicStore.isNotificationGranted"
                            size="small"
                            :helper="t('user_helperNotificationEmergencyUpdateSetting')"
                            class="mt-1"
                            @input-click="updateEmergencyUpdateNotification()"
                        >
                            {{ t("user_notificationEmergencyUpdateSetting") }}
                        </GlobalToggle>
                        <GlobalSelectInput
                            v-model="userStore.syncedSettings.chatMessageNotification"
                            :disabled="!logicStore.isNotificationGranted"
                            :label="t('user_notificationChatMessageSetting')"
                            :helper="t('user_helperNotificationChatMessageSetting')"
                            helper-type="text"
                            input-position="row"
                            class="mt-1"
                            label-size="small"
                            input-size="small"
                            label-classes="mb-0!"
                            :options="[
                                { value: MessageNotification.ALL, label: t('user_notificationChatMessageSettingAll') },
                                { value: MessageNotification.PING, label: t('user_notificationChatMessageSettingPing') },
                                { value: MessageNotification.OFF, label: t('user_notificationChatMessageSettingOff') },
                            ]"
                            @change="updateMessageNotification()"
                        />
                        <GlobalToggle
                            v-model="userStore.syncedSettings.customSoundNotification"
                            :disabled="!logicStore.isNotificationGranted"
                            size="small"
                            class="mt-1"
                            :helper="t('user_helperNotificationCustomSoundSetting')"
                            @input-click="updateCustomSoundNotification()"
                        >
                            {{ t("user_notificationCustomSoundSetting") }}
                        </GlobalToggle>
                    </div>

                    <div class="mt-4">
                        <div>
                            <p
                                class="
                                    font-medium text-gray-900
                                    dark:text-white
                                "
                            >
                                {{ t("profile_dateTimeFormats") }}
                            </p>
                            <p
                                class="
                                    text-xs text-gray-500
                                    dark:text-gray-400
                                "
                            >
                                {{ t("profile_dateTimeFormatsHelper") }}
                            </p>
                        </div>

                        <GlobalErrorText
                            v-if="updateDateTimeFormatingError"
                            :icon="false"
                            class="text-sm"
                            weight="font-medium"
                            :text="updateDateTimeFormatingError"
                        />
                        <div
                            class="
                                ml-4
                                md:ml-8
                            "
                        >
                            <GlobalSelectInput
                                v-model="userStore.syncedSettings.hour12FormatingPreference"
                                :label="t('user_timeFormatSetting')"
                                :helper="t('user_timeFormatSettingHelper')"
                                helper-type="text"
                                input-position="row"
                                input-size="small"
                                label-size="small"
                                label-classes="mb-0!"
                                :options="[
                                    { value: undefined, label: t('user_timeFormatSettingAutomatic') },
                                    { value: false, label: t('user_timeFormatSetting24h') },
                                    { value: true, label: t('user_timeFormatSetting12h') },
                                ]"
                                class="mt-1"
                                @change="updateHourFormatingPreference()"
                            />
                            <GlobalSelectInput
                                v-model="userStore.syncedSettings.dateFormatingPreference"
                                :label="t('user_dateFormatSetting')"
                                :helper="t('user_dateFormatSettingHelper')"
                                class="mt-1"
                                helper-type="text"
                                input-position="row"
                                input-size="small"
                                label-size="small"
                                label-classes="mb-0!"
                                :options="[
                                    { value: DateFormatingSetting.AUTO, label: t('user_timeFormatSettingAutomatic') },
                                    { value: DateFormatingSetting.DMY, label: t('user_dateFormatSettingDMY') },
                                    { value: DateFormatingSetting.YMD, label: t('user_dateFormatSettingYMD') },
                                    { value: DateFormatingSetting.MDY, label: t('user_dateFormatSettingMDY') },
                                ]"
                                @change="updateDateFormatingPreference()"
                            />

                            <GlobalToggle
                                v-model="userStore.syncedSettings.shortDateFormatPreference"
                                size="small"
                                :helper="t('profile_shortDateSettingHelper')"
                                class="mt-1"
                                @input-click="updateShortDateFormatPreference()"
                            >
                                {{ t("profile_shortDateSettingTitle") }}
                            </GlobalToggle>
                        </div>
                    </div>
                </div>

                <GlobalToggle
                    v-model="logicStore.darkMode"
                    :helper="t('user_helperDarkModeSetting')"
                    side="right"
                    class="mt-4"
                    @input-click="updateDarkMode()"
                >
                    {{ t("user_darkModeSetting") }}
                </GlobalToggle>
                <GlobalToggle
                    v-model="userStore.syncedSettings.presenceEnabled"
                    :helper="t('presence_settingsHelp')"
                    side="right"
                    class="mt-4"
                    @input-click="updatePresence()"
                >
                    {{ t("presence_settings") }}
                </GlobalToggle>
                <GlobalToggle
                    v-model="userStore.syncedSettings.globalAnalytics"
                    :helper="t('user_analyticsDisclaimer')"
                    side="right"
                    class="mt-4"
                    @input-click="updateAnalytics()"
                >
                    {{ t("user_analyticsSetting") }}
                </GlobalToggle>
                <GlobalToggle
                    v-model="logicStore.isDiscordOpenWeb"
                    :helper="t('user_helperDiscordLinkSetting')"
                    side="right"
                    class="mt-4"
                    @input-click="updateDiscordOpen()"
                >
                    {{ t("user_discordLinkSetting") }}
                </GlobalToggle>
                <GlobalToggle
                    v-model="logicStore.isDebugLoggerEnabled"
                    :helper="t('user_helperDebugModeSetting')"
                    side="right"
                    class="mt-4"
                    @input-click="updateDebugLogger()"
                >
                    {{ t("user_debugModeSetting") }}
                </GlobalToggle>
            </div>

            <div class="mt-8 flex w-full">
                <GlobalButton
                    type="outline-solid"
                    class="
                        ml-auto w-full
                        lg:w-fit
                    "
                    :disabled="isResettingSettings"
                    size="full"
                    @click="resetSettings()"
                >
                    {{ t("user_resetSettings") }}
                </GlobalButton>
                <GlobalErrorText v-if="resetSettingsError" :text="resetSettingsError" :icon="false" class="mt-2 text-sm font-semibold" />
            </div>
        </GlobalCard>
    </div>
</template>

<style scoped></style>
