<script setup lang="ts">
import type { ErrorPresentation } from "@/utils/errorDiagnostics";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import { RouterView, useRoute, useRouter } from "vue-router";
import { WSState } from "@/@types/types.ts";
import GlobalFooter from "@/components/GlobalFooter.vue";
import NotificationPermissionModal from "@/components/Modals/NotificationPermissionModal.vue";
import WarningNoContactModal from "@/components/Modals/WarningNoContactModal.vue";
import AlertBanner from "@/components/Navbar/AlertBanner.vue";
import NavbarContainer from "@/components/Navbar/NavbarContainer.vue";
import ChangelogRecap from "@/components/Profile/ChangelogRecap.vue";
import GlobalAlert from "@/components/utils/GlobalAlert.vue";
import GlobalErrorText from "@/components/utils/GlobalErrorText.vue";
import GlobalLoader from "@/components/utils/GlobalLoader.vue";
import GlobalRuntimeError from "@/components/utils/GlobalRuntimeError.vue";
import { useAlertStore } from "@/stores/alertStore";
import { useLogicStore } from "@/stores/logicStore.ts";
import { useUserStore } from "@/stores/userStore";
import { stopWebsocket } from "@/utils/functions/handleWebsocket.ts";
import { errorPresentation } from "@/utils/functions/stringFunctions";
import { initializationRetry } from "@/utils/initializationRecovery";
import { providePortalPresence } from "@/utils/portalPresence";

providePortalPresence();

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const alertStore = useAlertStore();
const logicStore = useLogicStore();
const userStore = useUserStore();

const isLoadingPage = ref(true);
const errorLoadingPage = ref<ErrorPresentation>("");

onMounted(async () => {
    errorLoadingPage.value = "";
    isLoadingPage.value = true;

    try {
        await router.isReady();
    }
    catch (error) {
        errorLoadingPage.value = errorPresentation(error, t("error_globalLoading"));
    }
    finally {
        isLoadingPage.value = false;
    }
});

const showMOTDAlertBanner = computed(() => {
    const now = new Date();
    const messageOfTheDay = logicStore.medrunnerSettings?.messageOfTheDay;
    const dateRange = messageOfTheDay?.dateRange;

    return (
        logicStore.isMOTDBannerVisible
        && messageOfTheDay
        && messageOfTheDay.message
        && (!dateRange || (dateRange.startDate && dateRange.endDate && now >= dateRange.startDate && now <= dateRange.endDate))
    );
});

const showWSAlertBanner = computed(() => {
    return (
        !logicStore.wsManualReconnect && (logicStore.currentWSState === WSState.RECONNECTING || logicStore.currentWSState === WSState.DISCONNECTED)
    );
});

const getWSAlertBannerMessage = computed(() => {
    return logicStore.currentWSState === WSState.RECONNECTING ? t("error_webSocketReconnection") : t("error_webSocketDisconnected");
});

function reloadPage() {
    void stopWebsocket();
    window.location.reload();
}
</script>

<template>
    <GlobalRuntimeError />
    <div>
        <GlobalAlert v-if="alertStore.showAlert" />

        <AlertBanner
            v-if="route.name !== 'login' && route.name !== 'loginLink' && route.name !== 'auth' && route.name !== 'redeem' && route.name !== 'chat-popout' && showWSAlertBanner"
            icon="warning"
            :message="getWSAlertBannerMessage"
            :show-button="logicStore.currentWSState !== WSState.RECONNECTING"
            :color="logicStore.currentWSState === WSState.RECONNECTING ? 'yellow' : 'red'"
            font-weight="medium"
            :button-text="logicStore.currentWSState === WSState.DISCONNECTED ? t('home_reload') : undefined"
            :button-function="logicStore.currentWSState === WSState.DISCONNECTED ? () => reloadPage() : undefined"
        />

        <AlertBanner
            v-if="route.name !== 'auth' && logicStore.showNewUpdateBanner"
            icon="info"
            :message="t('home_reloadPage')"
            :show-button="true"
            color="yellow"
            font-weight="medium"
            :button-text="t('home_reload')"
            :button-function="() => reloadPage()"
        />

        <div
            class="
                flex min-h-screen flex-col
                dark:bg-gray-800 dark:text-white
            "
        >
            <NavbarContainer
                v-if="
                    route.name !== 'login' && route.name !== 'loginLink' && route.name !== 'auth' && route.name !== 'redeem' && route.name !== '404' && route.name !== 'chat-popout'
                "
                :class="isLoadingPage ? 'invisible' : ''"
            />

            <AlertBanner
                v-if="route.name !== 'login' && route.name !== 'loginLink' && route.name !== 'auth' && route.name !== 'redeem' && route.name !== 'chat-popout' && showMOTDAlertBanner"
                :message="logicStore.medrunnerSettings?.messageOfTheDay?.message ?? ''"
                :show-button="true"
                :button-function="
                    () => {
                        logicStore.isMOTDBannerVisible = false;
                    }
                "
            />

            <div v-if="isLoadingPage || logicStore.isRouterLoading" class="flex w-full grow items-center justify-center">
                <GlobalLoader width="w-16" height="h-16" text-size="text-lg" spacing="mb-6" />
            </div>

            <div v-else-if="errorLoadingPage || logicStore.errorInitializingApp" class="flex w-full grow items-center justify-center">
                <div class="flex flex-col items-center gap-4">
                    <GlobalErrorText :text="logicStore.errorInitializingApp || errorLoadingPage || t('error_globalLoading')" />
                    <button v-if="initializationRetry" type="button" class="rounded-lg border px-4 py-2" @click="initializationRetry()">
                        {{ t('login_retryInitialization') }}
                    </button>
                </div>
            </div>

            <RouterView
                v-else
                class="w-full grow"
                :class="
                    route.name === 'login' || route.name === 'loginLink' || route.name === 'auth' || route.name === 'redeem' || route.name === 'chat-popout'
                        ? 'my-0'
                        : showMOTDAlertBanner
                            ? 'mt-6 mb-14'
                            : 'my-14'
                "
            />
            <GlobalFooter v-if="!isLoadingPage && route.name !== 'login' && route.name !== 'loginLink' && route.name !== 'auth' && route.name !== 'redeem' && route.name !== 'chat-popout'" />
        </div>

        <ChangelogRecap
            v-if="userStore.isAuthenticated && !isLoadingPage && !logicStore.isRouterLoading && !errorLoadingPage && !logicStore.errorInitializingApp
                && route.name !== 'login' && route.name !== 'loginLink' && route.name !== 'auth' && route.name !== 'redeem'"
            announcement
        />
        <NotificationPermissionModal v-if="logicStore.showNotificationPermissionModal" @close="logicStore.showNotificationPermissionModal = false" />

        <WarningNoContactModal
            v-if="logicStore.warningNoContactId"
            :emergency-id="logicStore.warningNoContactId"
            @close="logicStore.warningNoContactId = undefined"
        />
    </div>
</template>

<style scoped></style>
