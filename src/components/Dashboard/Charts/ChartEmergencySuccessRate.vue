<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import GlobalCard from "@/components/utils/GlobalCard.vue";
import { useUserStore } from "@/stores/userStore";

const userStore = useUserStore();
const { t } = useI18n();

const successRate = computed(() => {
    const stats = userStore.user.clientStats.missions;
    const success = Number(stats.success);
    const total = success + Number(stats.failed);
    return total > 0 ? Math.round((success / total) * 1000) / 10 : null;
});
</script>

<template>
    <GlobalCard class="text-center">
        <p
            class="
                font-Mohave text-4xl font-bold text-gray-900 uppercase
                dark:text-white
            "
        >
            {{ successRate !== null ? `${successRate}%` : t("home_noData") }}
        </p>
        <p
            class="
                font-Mohave text-lg text-gray-500
                dark:text-gray-400
            "
        >
            {{ t("home_emergencySuccessRate") }}
        </p>
    </GlobalCard>
</template>

<style scoped></style>
