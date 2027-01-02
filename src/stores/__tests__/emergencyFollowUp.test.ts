import type { HttpModels } from "@medrunner/api-sdk";
import { ChatWindowState } from "@medrunner/api-sdk";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, it, vi } from "vitest";
import { beginSession } from "@/utils/sessionLifecycle";
import { useEmergencyStore } from "../emergencyStore";

const api = vi.hoisted(() => ({ followUp: vi.fn(), emergency: vi.fn() }));
vi.mock("@/utils/medrunnerClient", () => ({ api: {
    chatmessage: { followup: { get: (options: unknown) => api.followUp(options) } },
    emergency: { byEmergencyId: (id: string) => ({ get: () => api.emergency(id) }) },
} }));
beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
});
const followUp = { id: "concluded", isComplete: true, rating: 0, chatWindow: { state: ChatWindowState.FollowUp } } as HttpModels.Emergency;

it("restores follow-up after reload and keeps its chat after dismissing completion", async () => {
    api.followUp.mockResolvedValue({ data: [followUp], totalCount: 1, paginationToken: null });
    const store = useEmergencyStore();
    await store.restoreConversation();
    expect(store.trackedEmergency?.id).toBe("concluded");
    store.completionDismissed = true;
    store.trackConversation({ ...followUp, rating: 1 });
    expect(store.completionDismissed).toBe(true);
    expect(store.trackedEmergency?.id).toBe("concluded");
});

it("prefers an active emergency and retains the concluded conversation for selection", async () => {
    api.followUp.mockResolvedValue({ data: [followUp], totalCount: 1, paginationToken: null });
    api.emergency.mockResolvedValue({ id: "active", isComplete: false });
    const store = useEmergencyStore();
    await store.restoreConversation("active");
    expect(store.trackedEmergency?.id).toBe("active");
    expect(store.followUpConversations.map(alert => alert.id)).toEqual(["concluded"]);
    store.trackConversation(followUp);
    expect(store.trackedEmergency?.isComplete).toBe(true);
});

it("removes expired follow-up choices while keeping the selected read-only history", () => {
    const store = useEmergencyStore();
    store.trackConversation(followUp);
    store.trackConversation({ ...followUp, chatWindow: { ...followUp.chatWindow!, state: ChatWindowState.Closed } });
    expect(store.followUpConversations).toEqual([]);
    expect(store.trackedEmergency?.chatWindow?.state).toBe(ChatWindowState.Closed);
    store.resetTrackedEmergency();
    expect(store.trackedEmergency).toBeUndefined();
});

it("does not restore a previous account's follow-up after the session changes", async () => {
    const deferred = Promise.withResolvers<{ data: HttpModels.Emergency[]; totalCount: number; paginationToken: null }>();
    api.followUp.mockReturnValueOnce(deferred.promise);
    const store = useEmergencyStore();
    const loading = store.restoreConversation();
    beginSession();
    deferred.resolve({ data: [followUp], totalCount: 1, paginationToken: null });
    await loading;
    expect(store.trackedEmergency).toBeUndefined();
    expect(store.followUpConversations).toEqual([]);
});
