<script setup lang="ts">
import type { WebSocketMessage } from "@/@types/types.ts";

import type { ErrorPresentation } from "@/utils/errorDiagnostics";
import { MissionStatus } from "@medrunner/api-sdk";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import { useRouter } from "vue-router";
import { AlertColors } from "@/@types/types.ts";
import EmergencyChatBox from "@/components/Emergency/EmergencyChatBox.vue";
import EmergencyCompletion from "@/components/Emergency/EmergencyCompletion.vue";
import EmergencyDetailsForm from "@/components/Emergency/EmergencyDetailsForm.vue";
import EmergencyReportForm from "@/components/Emergency/EmergencyReportForm.vue";
import EmergencyTracking from "@/components/Emergency/EmergencyTracking.vue";
import ServiceStatus from "@/components/Emergency/ServiceStatus.vue";
import GlobalCard from "@/components/utils/GlobalCard.vue";
import GlobalErrorText from "@/components/utils/GlobalErrorText.vue";
import { useAlertStore } from "@/stores/alertStore.ts";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useUserStore } from "@/stores/userStore";
import { getEmergencyStatusSubtitle, getEmergencyStatusTitle } from "@/utils/functions/getStringsFunctions.ts";
import { sendBrowserNotification } from "@/utils/functions/notificationFunctions.ts";
import { errorPresentation } from "@/utils/functions/stringFunctions.ts";
import { subscribeEmergency } from "@/utils/medrunnerClient";
import { subscribeToEmergencyEvents } from "@/utils/websocket/emergencySubscription.ts";

const emergencyStore = useEmergencyStore();
const userStore = useUserStore();
const { t } = useI18n();
const router = useRouter();
const alertStore = useAlertStore();

const loadingEmergency = ref(false);
const errorLoadingEmergency = ref<ErrorPresentation>("");
const respondingTeamNumber = ref(0);
const oldEmergencyStatus = ref<number | undefined>(undefined);
let unsubscribeEmergencyEvents: (() => void) | undefined;

async function handleEmergencyCreate(message: WebSocketMessage): Promise<void> {
    try {
        const newEmergency = await emergencyStore.refreshEmergencyForEvent(message.id);

        if (newEmergency.clientId === userStore.user.id && !newEmergency.isComplete) {
            emergencyStore.trackConversation(newEmergency);
            oldEmergencyStatus.value = newEmergency.status ?? undefined;
        }
    }
    catch (error) {
        alertStore.newAlert(AlertColors.RED, errorPresentation(error, t("error_globalLoading")), false, "warning", 5000);
    }
}

async function handleEmergencyUpdate(message: WebSocketMessage): Promise<void> {
    try {
        const updatedEmergency = await emergencyStore.refreshEmergencyForEvent(message.id);

        if (emergencyStore.trackedEmergency && updatedEmergency.id === emergencyStore.trackedEmergency.id) {
            emergencyStore.trackConversation(updatedEmergency);

            if ((updatedEmergency.respondingTeam?.staff?.length ?? 0) !== respondingTeamNumber.value && (updatedEmergency.respondingTeam?.staff?.length ?? 0) > 0) {
                emergencyStore.trackedEmergencyTeamDetails = await emergencyStore.fetchEmergencyTeamDetail(updatedEmergency.id);
                respondingTeamNumber.value = (updatedEmergency.respondingTeam?.staff?.length ?? 0);
            }

            if (
                updatedEmergency.status !== MissionStatus.Received
                && oldEmergencyStatus.value !== updatedEmergency.status
                && userStore.syncedSettings.emergencyUpdateNotification
            ) {
                await sendBrowserNotification(
                    getEmergencyStatusTitle(updatedEmergency.status),
                    `emergencyUpdate-${updatedEmergency.id}-${updatedEmergency.updated}`,
                    getEmergencyStatusSubtitle(updatedEmergency.status),
                    () => {
                        window.focus();
                        void router.push({ name: "emergency" });
                    },
                );
            }

            oldEmergencyStatus.value = updatedEmergency.status ?? undefined;
        }
    }
    catch (error) {
        alertStore.newAlert(AlertColors.RED, errorPresentation(error, t("error_globalLoading")), false, "warning", 5000);
    }
}

onMounted(async () => {
    errorLoadingEmergency.value = "";
    unsubscribeEmergencyEvents = subscribeToEmergencyEvents(subscribeEmergency, {
        onCreate: handleEmergencyCreate,
        onUpdate: handleEmergencyUpdate,
    });

    loadingEmergency.value = true;
    try {
        await emergencyStore.restoreConversation(userStore.user.activeEmergency);
        if (emergencyStore.trackedEmergency?.id) {
            emergencyStore.trackedEmergencyTeamDetails = await emergencyStore.fetchEmergencyTeamDetail(emergencyStore.trackedEmergency.id);
            respondingTeamNumber.value = emergencyStore.trackedEmergency.respondingTeam?.staff?.length ?? 0;
        }
    }
    catch (error) {
        errorLoadingEmergency.value = errorPresentation(error, t("error_loadingTrackedEmergency"));
    }
    finally {
        loadingEmergency.value = false;
    }
});

async function selectConversation(id: string) {
    try {
        emergencyStore.trackConversation(await emergencyStore.fetchEmergency(id));
    }
    catch (error) {
        alertStore.newAlert(AlertColors.RED, errorPresentation(error, t("error_loadingTrackedEmergency")));
    }
}

onBeforeUnmount(() => {
    unsubscribeEmergencyEvents?.();
});
</script>

<template>
    <div
        class="
            content-container flex flex-col gap-10
            xl:flex-row
        "
    >
        <div class="xl:w-1/2">
            <div v-if="errorLoadingEmergency || userStore.isBlocked">
                <div class="min-h-11">
                    <h2 class="font-Mohave text-2xl font-semibold uppercase">
                        {{ t("home_OngoingEmergency") }}
                    </h2>
                </div>

                <GlobalCard class="mt-8">
                    <div class="flex w-full items-center justify-center py-[4.65rem]">
                        <GlobalErrorText :text="userStore.isBlocked ? t('error_blockedUser') : errorLoadingEmergency" />
                    </div>
                </GlobalCard>
            </div>
            <div v-else-if="emergencyStore.trackedEmergency">
                <EmergencyTracking v-if="!emergencyStore.trackedEmergency.isComplete" />
                <EmergencyDetailsForm
                    v-if="!emergencyStore.trackedEmergency.isComplete"
                    class="mt-10"
                />
                <EmergencyCompletion
                    v-else-if="!emergencyStore.completionDismissed"
                    @rated-emergency="emergencyStore.completionDismissed = true"
                />
                <EmergencyReportForm v-else />
            </div>

            <EmergencyReportForm v-else />
        </div>

        <div class="xl:w-1/2">
            <div v-if="emergencyStore.trackedEmergency && !userStore.isBlocked">
                <select
                    v-if="emergencyStore.followUpConversations.length > 0"
                    :value="emergencyStore.trackedEmergency?.id"
                    :aria-label="t('tracking_chatTitle')"
                    class="
                        mb-4 w-full rounded-lg border border-gray-300 p-2
                        dark:border-gray-600 dark:bg-gray-800
                    "
                    @change="selectConversation(($event.target as HTMLSelectElement).value)"
                >
                    <option v-if="userStore.user.activeEmergency" :value="userStore.user.activeEmergency">
                        {{ t("home_OngoingEmergency") }}
                    </option>
                    <option v-if="emergencyStore.trackedEmergency?.isComplete && !emergencyStore.followUpConversations.some(alert => alert.id === emergencyStore.trackedEmergency?.id)" :value="emergencyStore.trackedEmergency?.id">
                        {{ emergencyStore.trackedEmergency?.missionName }}
                    </option>
                    <option v-for="alert in emergencyStore.followUpConversations" :key="alert.id ?? undefined" :value="alert.id ?? undefined">
                        {{ alert.missionName || alert.id }}
                    </option>
                </select>
                <EmergencyChatBox />
            </div>

            <div v-else>
                <ServiceStatus />
            </div>
        </div>
    </div>
</template>
