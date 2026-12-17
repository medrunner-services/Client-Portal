<script setup lang="ts">
import type { PresenceResult, PresenceScope } from "@medrunner/api-client";
import { PresenceClient } from "@medrunner/api-client";
import { computed, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useUserStore } from "@/stores/userStore";
import { api } from "@/utils/medrunnerClient";

const route = useRoute();
const userStore = useUserStore();
const resourceStore = useEmergencyStore();
const { t } = useI18n();
const state = ref<PresenceResult>({ available: false, snapshots: [] });
let client: PresenceClient | undefined;
const scope = computed<PresenceScope | undefined>(() => {
    const page = String(route.name ?? "");
    if (!userStore.isAuthenticated || ["login", "loginLink", "auth", "citizen-id-auth", "404"].includes(page))
        return undefined;
    const resourceId = resourceStore.trackedEmergency?.id;
    if (page === "chat-popout") {
        const selected = String(route.params.selectedId ?? resourceId ?? "");
        return selected ? { portal: "Client", page, resourceId: selected } : undefined;
    }
    if ((page === "emergency" || page === "missions") && resourceId)
        return { portal: "Client", page: "emergency", resourceId };
    return { portal: "Client", page: page === "emergency" ? "emergency-home" : page, resourceId: null };
});
watch(scope, (value) => {
    if (!value) {
        void client?.stop();
        client = undefined;
        state.value = { available: false, snapshots: [] };
        return;
    }
    client ??= new PresenceClient(() => api.websocket.initializePresence(), value => state.value = value);
    client.setScope(value);
    client.start();
}, { immediate: true });
onUnmounted(() => {
    void client?.stop();
});
</script>

<template>
    <aside
        v-if="scope" class="
            flex flex-wrap gap-x-6 gap-y-1 px-4 py-2 text-xs text-gray-600
            dark:text-gray-300
        " aria-live="polite"
    >
        <span v-if="!state.available">{{ t('presence_unavailable') }}</span>
        <div v-for="snapshot in state.available ? state.snapshots : []" :key="snapshot.scope.page" class="flex flex-wrap gap-x-2">
            <strong>{{ t(snapshot.scope.page === '$portal' ? 'presence_portal' : 'presence_page') }}: {{ snapshot.counts.total }}</strong>
            <span>{{ t('presence_active') }}: {{ snapshot.counts.active }}</span>
            <span>{{ t('presence_idle') }}: {{ snapshot.counts.idle }}</span>
            <span>{{ t('presence_away') }}: {{ snapshot.counts.away }}</span>
        </div>
    </aside>
</template>
