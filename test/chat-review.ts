import { createMetadataClient, DiscordReferences } from "@medrunner/portal-shared-components";
import { createPinia } from "pinia";
import { createApp, h, ref, watch } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import ChatBox from "@/components/Emergency/EmergencyChatBox.vue";
import Transcript from "@/components/Modals/ChatTranscriptModal.vue";
import { i18n } from "@/i18n";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useLogicStore } from "@/stores/logicStore";
import { useUserStore } from "@/stores/userStore";
import { actor, api, baseUrl, info, manualLease, notify } from "./chat-review-client";
import "@medrunner/portal-shared-components/styles.css";
import "@/assets/main.css";

const transcript = ref(false);
const popup = new URLSearchParams(location.search).get("surface") === "popup";
const pinia = createPinia();
const logic = useLogicStore(pinia);
const app = createApp({ render: () => h("main", { style: "max-width:900px;margin:auto;padding:16px;height:95vh" }, [
    h("nav", { style: "display:flex;gap:12px;margin-bottom:12px" }, [
        h("button", { id: "theme", onClick: () => {
            logic.darkMode = !logic.darkMode;
        } }, "Theme"),
        h("button", { id: "transcript", onClick: () => {
            transcript.value = !transcript.value;
        } }, "Transcript"),
    ]),
    h(ChatBox, { isPopupWindow: popup }),
    transcript.value
        ? h(Transcript, { emergencyId: info.mission.id, respondingTeam: info.mission.respondingTeam.allMembers, client: { id: info.client.id, rsiHandle: info.client.rsiHandle, discordId: info.client.discordId }, onClose: () => {
                transcript.value = false;
            } })
        : null,
]) });
app.use(pinia);
app.use(i18n);
i18n.global.locale.value = "en-US";
app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: "/", component: { render: () => null } }] }));
const user = useUserStore();
user.user = actor;
user.isAuthenticated = true;
user.syncedSettings.globalNotifications = false;
user.syncedSettings.globalAnalytics = false;
user.syncedSettings.presenceEnabled = false;
logic.darkMode = true;
watch(() => logic.darkMode, (dark) => {
    document.documentElement.classList.toggle("dark", dark);
    document.body.style.backgroundColor = dark ? "#111827" : "#f3f4f6";
    document.body.style.color = dark ? "white" : "#111827";
}, { immediate: true });
const store = useEmergencyStore();
store.trackedEmergency = info.mission;
app.use(DiscordReferences, { client: createMetadataClient(async () => []), light: () => !logic.darkMode, link: (url: string) => url, labels: { loading: () => "Loading", unavailable: () => "Unavailable" } });
app.mount("#app");
Object.assign(window, { chatReview: { user, logic, store, info, api, notify, baseUrl, transcript, manualLease } });
