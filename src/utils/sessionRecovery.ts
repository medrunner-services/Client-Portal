import type { Router } from "vue-router";
import { getActivePinia } from "pinia";
import { AlertColors } from "@/@types/types";
import { i18n } from "@/i18n";
import { useAlertStore } from "@/stores/alertStore";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useLogicStore } from "@/stores/logicStore";
import { useUserStore } from "@/stores/userStore";
import { presentFailure, runtimeFailure } from "@/utils/errorDiagnostics";
import { clearSessionExpirations, isSessionRejected, isSessionUnavailable } from "@/utils/functions/sessionFunctions";
import { emergencySession } from "@/utils/medrunnerClient";
import { configureSessionRecovery, isCurrentSession, rejectSession, sessionGeneration, sessionWasRejected } from "@/utils/sessionLifecycle";

let unavailable: unknown;
export let passiveRecoveryEnabled = false;
export function enablePassiveRecovery(value: boolean) {
    passiveRecoveryEnabled = value;
}

export function installSessionRecovery(router: Pick<Router, "replace">) {
    configureSessionRecovery(() => {
        const user = useUserStore();
        const wasAuthenticated = user.isAuthenticated;
        if (!unavailable)
            clearSessionExpirations();
        user.isAuthenticated = false;
        user.user = {};
        user.redeemedCodes = [];
        user.isBlocked = false;
        useEmergencyStore().resetTrackedEmergency();
        runtimeFailure.value = undefined;
        void emergencySession?.dispose().catch(() => {});
        if (unavailable) {
            useLogicStore().errorInitializingApp = presentFailure(unavailable, i18n.global.t("login_initializationRetry"));
            const generation = sessionGeneration();
            void import("@/utils/initializationRecovery").then(({ initializationRetry, initializeWithRecovery }) => {
                if (isCurrentSession(generation))
                    initializationRetry.value = () => initializeWithRecovery(true);
            });
        }
        else if (wasAuthenticated) {
            useAlertStore().newAlert(AlertColors.YELLOW, i18n.global.t("login_sessionExpired"));
            void router.replace({ name: "login" });
        }
    });
}

/** Explicit sign-in owns its errors until initialization succeeds. */
export function recoverSessionFailure(error: unknown, origin?: number): boolean {
    if (!getActivePinia() || (!isSessionRejected(error) && !isSessionUnavailable(error)) || (!useUserStore().isAuthenticated && !sessionWasRejected()) || !passiveRecoveryEnabled)
        return false;
    unavailable = isSessionUnavailable(error) ? error : undefined;
    rejectSession(origin);
    unavailable = undefined;
    return true;
}
