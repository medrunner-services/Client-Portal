import { shallowRef } from "vue";
import { i18n } from "@/i18n";
import router from "@/router";
import { useLogicStore } from "@/stores/logicStore";
import { presentFailure } from "@/utils/errorDiagnostics";
import { initializeApp } from "@/utils/initializeApp";
import { rejectSession } from "@/utils/sessionLifecycle";

export const initializationRetry = shallowRef<(() => Promise<void>) | null>(null);
let pending: Promise<void> | undefined;
export function initializeWithRecovery(apiConnected: boolean): Promise<void> {
    return pending ??= run(apiConnected).finally(() => {
        pending = undefined;
    });
}
async function run(apiConnected: boolean) {
    const wasRetry = initializationRetry.value !== null;
    initializationRetry.value = null;
    if (wasRetry)
        (await import("@/utils/medrunnerClient")).initializeApi();
    const outcome = await initializeApp(apiConnected);
    const logic = useLogicStore();
    if (outcome.kind === "ready") {
        logic.errorInitializingApp = "";
        if (wasRetry)
            await router.replace("/");
    }
    else if (outcome.kind === "signed-out") {
        rejectSession();
        logic.errorInitializingApp = "";
    }
    else {
        const key = outcome.kind === "retryable-failure" ? "login_initializationRetry" : "error_appInitialization";
        logic.errorInitializingApp = presentFailure(outcome.error, i18n.global.t(key, { error: "" }));
        if (outcome.kind === "retryable-failure")
            initializationRetry.value = () => initializeWithRecovery(apiConnected);
    }
}
