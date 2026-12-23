import { beforeEach, expect, it, vi } from "vitest";
import { restartWebsocket } from "../handleWebsocket";

const mocks = vi.hoisted(() => ({
    stop: vi.fn(),
    start: vi.fn(),
    requestRenewal: vi.fn(),
    acquire: vi.fn(),
    logic: { wsManualReconnect: false, currentWSState: "" },
}));
vi.mock("@/stores/logicStore.ts", () => ({ useLogicStore: () => mocks.logic }));
vi.mock("@/utils/medrunnerClient.ts", () => ({
    credentials: { requestRenewal: mocks.requestRenewal, getCredential: mocks.acquire },
    emergencySession: { stop: mocks.stop, start: mocks.start, dispose: mocks.stop },
    ws: { stop: mocks.stop, start: mocks.start, state: "Connected" },
    initializeWebsocket: vi.fn(),
}));
beforeEach(() => {
    vi.resetAllMocks();
});

it("coalesces renewal and reconnects only after the active provider has renewed", async () => {
    let complete!: () => void;
    mocks.acquire.mockImplementation(() => new Promise<void>((resolve) => {
        complete = resolve;
    }));
    const first = restartWebsocket();
    const second = restartWebsocket();
    expect(first).toBe(second);
    await vi.waitFor(() => expect(mocks.acquire).toHaveBeenCalledOnce());
    expect(mocks.requestRenewal).toHaveBeenCalledOnce();
    expect(mocks.start).not.toHaveBeenCalled();
    complete();
    await first;
    expect(mocks.start).toHaveBeenCalledOnce();
    expect(mocks.logic.wsManualReconnect).toBe(false);
});

it("propagates renewal failure and permits a later retry", async () => {
    mocks.acquire.mockRejectedValueOnce(new Error("renewal failed"));
    await expect(restartWebsocket()).rejects.toThrow("renewal failed");
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.logic.wsManualReconnect).toBe(false);
    await restartWebsocket();
    expect(mocks.start).toHaveBeenCalledOnce();
});
