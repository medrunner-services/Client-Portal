import type { Router } from "vue-router";
import { getActivePinia } from "pinia";
import { AlertColors } from "@/@types/types";
import { i18n } from "@/i18n";
import { useAlertStore } from "@/stores/alertStore";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useUserStore } from "@/stores/userStore";
import { runtimeFailure } from "@/utils/errorDiagnostics";
import { clearSessionExpirations, isSessionRejected } from "@/utils/functions/sessionFunctions";
import { emergencySession } from "@/utils/medrunnerClient";
import { configureSessionRecovery, rejectSession, sessionWasRejected } from "@/utils/sessionLifecycle";

export let passiveRecoveryEnabled = false;
export function enablePassiveRecovery(value: boolean) {
    passiveRecoveryEnabled = value;
}

export function installSessionRecovery(router: Pick<Router, "replace">) {
    configureSessionRecovery(() => {
        const user = useUserStore();
        const wasAuthenticated = user.isAuthenticated;
        clearSessionExpirations();
        user.isAuthenticated = false;
        user.user = {};
        user.redeemedCodes = [];
        user.isBlocked = false;
        useEmergencyStore().resetTrackedEmergency();
        runtimeFailure.value = undefined;
        void emergencySession?.dispose().catch(() => {});
        if (wasAuthenticated) {
            useAlertStore().newAlert(AlertColors.YELLOW, i18n.global.t("login_sessionExpired"));
            void router.replace({ name: "login" });
        }
    });
}

/** Explicit sign-in owns its errors until initialization succeeds. */
export function recoverSessionFailure(error: unknown, origin?: number): boolean {
    if (!getActivePinia() || !isSessionRejected(error) || (!useUserStore().isAuthenticated && !sessionWasRejected()) || !passiveRecoveryEnabled)
        return false;
    rejectSession(origin);
    return true;
}
