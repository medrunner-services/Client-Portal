import { installPortalTelemetry } from "@medrunner/portal-shared-components/telemetry";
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
    applicationUrl: import.meta.url,
    development: import.meta.env.DEV,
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
    installPortalTelemetry({
        portal: "client-portal",
        version: __APP_VERSION__,
        applicationUrl: import.meta.url,
        development: import.meta.env.DEV,
        token: import.meta.env.VITE_POSTHOG_TOKEN,
        apiHost: import.meta.env.VITE_POSTHOG_HOST,
        session: () => {
            const user = useUserStore();
            return { authenticated: user.isAuthenticated, consent: user.syncedSettings.globalAnalytics, userId: user.user.id };
        },
    });
    installSessionRecovery(router);

    await initializeWithRecovery(apiInitialized);

    app.use(router);
    app.use(i18n);
    installDiscordReferences(app);

    app.mount("#app");

    if (loader && loader.parentNode) {
        loader.parentNode.removeChild(loader);
    }
})().catch(bootstrapFailure);
