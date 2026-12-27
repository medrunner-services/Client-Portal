import type { DecodedHubModels } from "@medrunner/api-sdk";
import type { ComputedRef, InjectionKey, Ref } from "vue";
import { createBrowserPresence } from "@medrunner/api-sdk/browser";
import { computed, inject, onUnmounted, provide, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useUserStore } from "@/stores/userStore";
import { realtimeOptions } from "@/utils/medrunnerClient";

type PresenceResult = DecodedHubModels.PresenceResult;
type PresenceScope = DecodedHubModels.PresenceScope;

interface PortalPresence {
    scope: ComputedRef<PresenceScope | undefined>;
    state: Ref<PresenceResult>;
}
const presenceKey: InjectionKey<PortalPresence> = Symbol("portal-presence");

export function providePortalPresence() {
    const route = useRoute();
    const userStore = useUserStore();
    const resourceStore = useEmergencyStore();
    const state = ref<PresenceResult>({ available: false, snapshots: [] });
    let client: ReturnType<typeof createBrowserPresence> | undefined;
    const scope = computed<PresenceScope | undefined>(() => {
        const page = String(route.name ?? "");
        if (!userStore.isAuthenticated || userStore.syncedSettings.presenceEnabled === false
            || ["login", "loginLink", "auth", "citizen-id-auth", "404"].includes(page)) {
            return undefined;
        }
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
        client ??= createBrowserPresence(realtimeOptions, value => state.value = value);
        client.setScope(value);
        client.start();
    }, { immediate: true });
    onUnmounted(() => {
        void client?.stop();
    });
    provide(presenceKey, { scope, state });
}

export function usePortalPresence() {
    const presence = inject(presenceKey);
    if (!presence)
        throw new Error("Portal presence requires its application provider");
    return presence;
}
