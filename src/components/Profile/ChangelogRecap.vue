<script setup lang="ts">
import type { WhatsNewCatalog } from "@medrunner/portal-shared-components/whats-new";
import WhatsNew from "@medrunner/portal-shared-components/whats-new";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import catalog from "@/content/whats-new.json";
import { useUserStore } from "@/stores/userStore";

defineProps<{ announcement?: boolean }>();

const { locale, t } = useI18n();
const userStore = useUserStore();
const storageKey = computed(() => userStore.user.id
    ? `medrunner.client.whatsNew.dismissed:${userStore.user.id}`
    : undefined);
const buildVersion = __APP_VERSION__;
const buildDate = __APP_BUILD_DATE__;
const releases = catalog as WhatsNewCatalog;
const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const labels = computed(() => ({
    title: t("user_whatsNew"),
    readMore: t("tracking_readMore"),
    close: t("button_close"),
    dismiss: t("chat_dismiss"),
    back: t("tracking_backCancelButton"),
    previous: t("history_previous"),
    next: t("history_next"),
    categories: {
        feature: t("user_newFeaturesTitle"),
        change: t("user_improvementsTitle"),
        fix: t("user_bugFixesTitle"),
    },
}));
</script>

<template>
    <WhatsNew
        v-if="storageKey" :key="storageKey"
        class="whats-new-theme" :catalog="releases" :labels="labels" :locale="locale" :asset-url="assetUrl" :build-version="buildVersion" :build-date="buildDate"
        :storage-key="storageKey" :announcement="announcement"
    />
</template>

<style scoped>
@reference "@/assets/main.css";

.whats-new-theme {
    --mr-wn-accent: theme("colors.primary-600");

    @variant dark {
        --mr-wn-accent: theme("colors.primary-50");
    }
}

.whats-new-theme :deep(.mr-wn-item),
.whats-new-theme :deep(.mr-wn-back) {
    color: var(--mr-wn-text);
}
</style>
