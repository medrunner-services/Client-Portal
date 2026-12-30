import { ChatFeed, createMetadataClient, DiscordReference, DiscordReferences, HistoryPresenceFilter } from "@medrunner/portal-shared-components";
import { createApp, h, ref } from "vue";
import WhatsNewKindIcon from "../../ref/portal-shared-components/src/whats-new/WhatsNewKindIcon.vue";
import "@/assets/main.css";
import "@medrunner/portal-shared-components/styles.css";
import "../../ref/portal-shared-components/src/whats-new/whats-new.css";

// Real shared components in the Client consumer; no authentication or live API initialization.
const params = new URLSearchParams(location.search);
const dark = params.get("theme") === "dark";
document.documentElement.classList.toggle("dark", dark);
document.body.style.background = dark ? "#111827" : "white";
const client = createMetadataClient(async references => references.map(reference => ({ reference, status: "resolved", name: reference.kind === "user" ? "Alex Example" : "Logistics Staff Specialist", color: "#71368A" })), "456");
client.prime([{ reference: { kind: "role", id: "123" }, status: "resolved", name: "Logistics Staff Specialist", color: "#71368A" }]);
const filters = ref({ aar: true });
const labels = { more: "Message actions", pinned: "Pinned", pins: "Pinned messages", morePins: "More pins", loadMore: "Load older", deletedSource: "Deleted message", onlyYou: "Only you", edited: "edited", readMore: "Read more", dismiss: "Dismiss", deleted: "Deleted", unread: "Unread", latest: "Latest", empty: "No messages", sending: "Sending", sendFailed: "Failed", retrySend: "Retry" };
const actions = [{ id: "reply", label: "Reply" }, { id: "pin", label: "Pin message" }];
const app = createApp({ render: () => h("main", { class: "mx-auto grid max-w-3xl gap-6 p-6 text-gray-900 dark:text-gray-100" }, [
    h("h1", { class: "text-2xl font-semibold" }, "Client shared component review"),
    h(DiscordReference, { kind: "role", id: "123", hideId: true, navigate: false, idActions: { copy: "Copy ID", copied: "Copied", failed: "Copy failed" } }),
    h("div", { class: "flex gap-3" }, ["feature", "change", "fix", "removal"].map(kind => h(WhatsNewKindIcon, { kind: kind as "feature" }))),
    h(HistoryPresenceFilter, { "modelValue": filters.value, "onUpdate:modelValue": (value) => { filters.value = value; }, "labels": { filters: "History filters", aar: "After-action report", feedback: "Feedback", any: "Any", present: "Present", missing: "Missing" } }),
    h("section", { class: "h-64 min-h-0 overflow-hidden rounded-sm border border-gray-400" }, [h(ChatFeed, { lightTheme: !dark, labels, actions: () => actions, items: [
        { kind: "message", id: "one", senderId: "123", author: "Alex Example", staff: false, contents: "Ready to assist.", pinned: true, created: new Date(), reply: { id: "source", author: "Jordan Example", contents: "Team formed.", deleted: false } },
    ] })]),
]) });
app.use(DiscordReferences, { client, guildId: "456", light: () => !dark, link: url => url, labels: { loading: () => "Loading", unavailable: () => "Unavailable" } });
app.mount("#app");
