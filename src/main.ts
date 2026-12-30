import { apm } from "@elastic/apm-rum";
import { ApmVuePlugin } from "@elastic/apm-rum-vue";
import { createPinia } from "pinia";
import { createApp } from "vue";
import { LocalStorageItems } from "@/@types/types.ts";

import { i18n } from "@/i18n";
import { useUserStore } from "@/stores/userStore.ts";
import { installDiscordReferences } from "@/utils/discordReferences";

import { configureFrontendDiagnostics, installDiagnosticHandling, showBootstrapFailure } from "@/utils/errorDiagnostics";
import { clearSessionExpirations, hasUsableSession } from "@/utils/functions/sessionFunctions.ts";
import { initializeWithRecovery } from "@/utils/initializationRecovery";
import { initializeApi } from "@/utils/medrunnerClient";
import { capturePortalSignIn } from "@/utils/portalSignIn";
import { installSessionRecovery, recoverSessionFailure } from "@/utils/sessionRecovery";
import App from "./App.vue";
import router from "./router";

import "@medrunner/portal-shared-components/styles.css";
import "./assets/main.css";

capturePortalSignIn();

configureFrontendDiagnostics({
    portal: "client-portal",
    version: __APP_VERSION__,
    canReport: () => {
        const user = useUserStore();
        return import.meta.env.VITE_ENABLE_APM === "true" && user.isAuthenticated && user.syncedSettings.globalAnalytics && apm.isActive();
    },
    report: (record) => {
        apm.captureError(new Error(`Frontend ${record.classification} failure`), {
            labels: { frontend_diagnostic_id: record.id, portal: record.portal, portal_version: record.version, classification: record.classification, occurred_at: record.timestamp },
        });
    },
});

function bootstrapFailure(error: unknown) {
    const { t } = i18n.global;
    showBootstrapFailure(error, t("error_generic"), {
        request: t("diagnostics_requestId"),
        frontend: t("diagnostics_frontendId"),
        copy: t("diagnostics_copy"),
        copied: t("diagnostics_copied"),
        failed: t("diagnostics_copyFailed"),
    });
}

const app = createApp(App);
installDiagnosticHandling(app, () => i18n.global.t("error_generic"), bootstrapFailure, recoverSessionFailure);
const loader = document.getElementById("loader");
const appVersion = __APP_VERSION__;

await (async () => {
    let apiInitialized = false;
    const refreshTokenExpiration = localStorage.getItem(LocalStorageItems.REFRESH_TOKEN_EXPIRATION);

    if (hasUsableSession(refreshTokenExpiration)) {
        try {
            initializeApi();
            apiInitialized = true;
        }
        catch (error) {
            bootstrapFailure(error);
            return;
        }
    }
    else {
        clearSessionExpirations();
    }

    app.use(createPinia());
    installSessionRecovery(router);

    await initializeWithRecovery(apiInitialized);

    const userStore = useUserStore();
    const isApmEnabled = import.meta.env.VITE_ENABLE_APM === "true" && userStore.isAuthenticated && userStore.syncedSettings.globalAnalytics;

    app.use(router);
    app.use(i18n);
    installDiscordReferences(app);
    app.use(ApmVuePlugin, {
        router,
        captureErrors: false,
        config: {
            serviceName: "client-portal",
            serverUrl: import.meta.env.VITE_APM_SERVER_URL,
            serverUrlPrefix: "/",
            serviceVersion: appVersion,
            active: isApmEnabled,
            disableInstrumentations: ["error"],
        },
    });

    app.mount("#app");

    if (loader && loader.parentNode) {
        loader.parentNode.removeChild(loader);
    }
})().catch(bootstrapFailure);
