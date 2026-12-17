// Local review entry only. Real App/nav/settings/presence; synthetic bootstrap metadata.
import { createPinia } from "pinia";
import { createApp, h } from "vue";
import { createMemoryHistory, createRouter, useRoute, useRouter } from "vue-router";
import App from "../../src/App.vue";
import UserSettings from "../../src/components/Profile/UserSettings.vue";
import { i18n } from "../../src/i18n";
import { useEmergencyStore } from "../../src/stores/emergencyStore";
import { useLogicStore } from "../../src/stores/logicStore";
import { useUserStore } from "../../src/stores/userStore";
import { initializeApi } from "../../src/utils/medrunnerClient";
import "../../src/assets/main.css";

const query = new URLSearchParams(location.search);
const user = query.get("user") === "beta" ? "beta" : "alpha";
const backend = query.get("replica") === "2" ? "http://localhost:5357" : "http://localhost:5356";
const session = await fetch(`${backend}/fixture/session?user=${user}&portal=client`, { credentials: "include" }).then(response => response.json());
localStorage.setItem("accessTokenExpiration", new Date(Date.now() + 3_000_000).toISOString());
localStorage.setItem("refreshTokenExpiration", new Date(Date.now() + 3_000_000).toISOString());
const pinia = createPinia();
const app = createApp(App);
app.use(pinia);
const userStore = useUserStore(pinia);
const logicStore = useLogicStore(pinia);
const resourceStore = useEmergencyStore(pinia);
userStore.user = session.user;
userStore.syncedSettings = { ...userStore.syncedSettings, ...session.settings };
userStore.isAuthenticated = true;
logicStore.currentWSState = 0;
logicStore.darkMode = query.get("theme") === "dark";
document.documentElement.classList.toggle("dark", logicStore.darkMode);
i18n.global.locale.value = "en-US";
initializeApi(backend);
const resources = { A: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" };
function select(id: string) {
    resourceStore.trackedEmergency = { id } as never;
}
select(resources.A);

const ReviewPage = {
    setup() {
        const route = useRoute();
        const navigator = useRouter();
        return () => h("section", { class: "content-container py-8" }, [
            h("p", { class: "mb-3 text-xs text-gray-500" }, `Local verification · Synthetic ${user} account · API replica ${session.replica} · Live SignalR + Redis`),
            h("div", { class: "mb-6 flex flex-wrap items-center justify-between gap-4" }, [
                h("h1", { class: "text-2xl font-semibold text-gray-900 dark:text-gray-50" }, route.name === "profile" ? "Portal settings" : `Emergency ${resourceStore.trackedEmergency?.id === resources.B ? "B" : "A"}`),
                h("div", { class: "flex flex-wrap gap-2" }, [
                    ...Object.entries(resources).map(([label, id]) => h("button", { type: "button", class: "rounded border border-gray-300 px-3 py-2 text-sm dark:text-gray-100", onClick: () => {
                        select(id);
                        void navigator.push("/emergency");
                    } }, `Resource ${label}`)),
                    h("button", { type: "button", class: "rounded border border-gray-300 px-3 py-2 text-sm dark:text-gray-100", onClick: () => navigator.push("/profile") }, "Settings"),
                ]),
            ]),
            route.name === "profile" ? h(UserSettings) : h("div", { class: "rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300" }, "Synthetic resource metadata for presence verification. Counts in the navigation are delivered by the production presence hub, not fixture values."),
        ]);
    },
};
const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: "/", name: "dashboard", component: ReviewPage },
    { path: "/emergency", name: "emergency", component: ReviewPage },
    { path: "/profile", name: "profile", component: ReviewPage },
] });
app.use(router);
await router.push(query.get("page") === "profile" ? "/profile" : "/emergency");
await router.isReady();
app.use(i18n).mount("#app");
