import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRenderer, nextTick, reactive } from "vue";
import { providePortalPresence } from "@/utils/portalPresence";

const fixture = vi.hoisted(() => ({
    route: { name: "emergency", params: {} as Record<string, string> },
    user: { isAuthenticated: true, syncedSettings: { presenceEnabled: true } },
    resource: { trackedEmergency: { id: "resource-a" } },
    clients: [] as { setScope: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[],
}));
vi.mock("vue-router", () => ({ useRoute: () => fixture.route }));
vi.mock("@/stores/userStore", () => ({ useUserStore: () => fixture.user }));
vi.mock("@/stores/emergencyStore", () => ({ useEmergencyStore: () => fixture.resource }));
vi.mock("@/utils/medrunnerClient", () => ({ api: { websocket: { initializePresence: vi.fn(), config: {}, tokenManager: {} } } }));
vi.mock("@medrunner/api-client", () => ({
    createPresenceConnection: vi.fn(),
    PresenceClient: class {
        setScope = vi.fn();
        start = vi.fn();
        stop = vi.fn(async () => {});
        constructor() { fixture.clients.push(this); }
    },
}));
const renderer = createRenderer<object, object>({
    patchProp: () => {},
    insert: () => {},
    remove: () => {},
    createElement: () => ({}),
    createText: () => ({}),
    createComment: () => ({}),
    setText: () => {},
    setElementText: () => {},
    parentNode: () => null,
    nextSibling: () => null,
});
let app: ReturnType<typeof renderer.createApp> | undefined;
function mount() {
    app = renderer.createApp({ setup() {
        providePortalPresence();
        return () => null;
    } });
    app.mount({});
}
beforeEach(() => {
    fixture.clients.length = 0;
    fixture.route = reactive({ name: "emergency", params: {} });
    fixture.user = reactive({ isAuthenticated: true, syncedSettings: { presenceEnabled: true } });
    fixture.resource = reactive({ trackedEmergency: { id: "resource-a" } });
});
afterEach(() => {
    app?.unmount();
    app = undefined;
});
describe("application-owned presence", () => {
    it("distinguishes selected resources, chat parameters and general pages using one lifecycle", async () => {
        mount();
        const client = fixture.clients[0];
        expect(client.setScope).toHaveBeenLastCalledWith({ portal: "Client", page: "emergency", resourceId: "resource-a" });
        fixture.resource.trackedEmergency = { id: "resource-b" };
        await nextTick();
        expect(client.setScope).toHaveBeenLastCalledWith({ portal: "Client", page: "emergency", resourceId: "resource-b" });
        fixture.route.name = "chat-popout";
        fixture.route.params = { selectedId: "chat-resource" };
        await nextTick();
        expect(client.setScope).toHaveBeenLastCalledWith({ portal: "Client", page: "chat-popout", resourceId: "chat-resource" });
        fixture.route.name = "profile";
        await nextTick();
        expect(client.setScope).toHaveBeenLastCalledWith({ portal: "Client", page: "profile", resourceId: null });
        expect(fixture.clients).toHaveLength(1);
    });
    it("does not construct a client for saved opt-out and stops it on logout", async () => {
        fixture.user.syncedSettings.presenceEnabled = false;
        mount();
        expect(fixture.clients).toHaveLength(0);
        fixture.user.syncedSettings.presenceEnabled = true;
        await nextTick();
        expect(fixture.clients).toHaveLength(1);
        fixture.user.isAuthenticated = false;
        await nextTick();
        expect(fixture.clients[0].stop).toHaveBeenCalledOnce();
        fixture.route.name = "profile";
        await nextTick();
        expect(fixture.clients).toHaveLength(1);
    });
    it.each(["login", "loginLink", "auth", "citizen-id-auth", "404"])("does not connect on public route %s", (name) => {
        fixture.route.name = name;
        mount();
        expect(fixture.clients).toHaveLength(0);
    });
});
