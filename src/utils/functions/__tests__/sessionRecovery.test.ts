import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, it, vi } from "vitest";
import { runtimeFailure } from "@/utils/errorDiagnostics";
import { createEventRefresh } from "@/utils/functions/eventRefreshFunctions";
import { initializationRetry, initializeWithRecovery } from "@/utils/initializationRecovery";
import { beginSession, sessionGeneration } from "@/utils/sessionLifecycle";
import { enablePassiveRecovery, installSessionRecovery, recoverSessionFailure } from "@/utils/sessionRecovery";

const state = vi.hoisted(() => ({
    user: { isAuthenticated: true, user: { id: "old" }, redeemedCodes: [], isBlocked: false, syncedSettings: { language: "de" } },
    alert: vi.fn(),
    navigate: vi.fn(),
    clear: vi.fn(),
    dispose: vi.fn(async () => {}),
    logic: { errorInitializingApp: "" },
    initialize: vi.fn(),
}));
vi.mock("@/i18n", () => ({ i18n: { global: { t: (key: string) => key } } }));
vi.mock("@/router", () => ({ default: { replace: state.navigate } }));
vi.mock("@/stores/userStore", () => ({ useUserStore: () => state.user }));
vi.mock("@/stores/alertStore", () => ({ useAlertStore: () => ({ newAlert: state.alert }) }));
vi.mock("@/stores/logicStore", () => ({ useLogicStore: () => state.logic }));
vi.mock("@/utils/medrunnerClient", () => ({ initializeApi: vi.fn(), emergencySession: { dispose: state.dispose } }));
vi.mock("@/stores/emergencyStore", () => ({ useEmergencyStore: () => ({ resetTrackedEmergency: state.clear }) }));
vi.mock("@/utils/initializeApp", () => ({ initializeApp: state.initialize }));

beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    vi.stubGlobal("localStorage", { removeItem: vi.fn() });
    state.user.isAuthenticated = true;
    state.user.user = { id: "old" };
    state.logic.errorInitializingApp = "";
    runtimeFailure.value = undefined;
    beginSession();
    installSessionRecovery({ replace: state.navigate });
    enablePassiveRecovery(true);
});
it("cleans once, preserves preferences, and uses an ordinary expiration toast", () => {
    const generation = sessionGeneration();
    const error = { kind: "http", status: 400, operationId: "Auth_ExchangeToken" };
    expect(recoverSessionFailure(error, generation)).toBe(true);
    expect(recoverSessionFailure(error, generation)).toBe(true);
    expect(state.user.isAuthenticated).toBe(false);
    expect(state.user.user).toEqual({});
    expect(state.user.syncedSettings).toEqual({ language: "de" });
    expect(state.alert).toHaveBeenCalledOnce();
    expect(state.alert.mock.calls[0][1]).toBe("login_sessionExpired");
    expect(state.dispose).toHaveBeenCalledOnce();
    expect(state.clear).toHaveBeenCalled();
    expect(state.navigate).toHaveBeenCalledWith({ name: "login" });
    expect(localStorage.removeItem).toHaveBeenCalledTimes(2);
    expect(runtimeFailure.value).toBeUndefined();
});
it("does not clean up a newer session or suppress explicit attempt errors", () => {
    const old = sessionGeneration();
    beginSession();
    recoverSessionFailure({ status: 401 }, old);
    expect(state.user.isAuthenticated).toBe(true);
    enablePassiveRecovery(false);
    expect(recoverSessionFailure({ status: 401 })).toBe(false);
    expect(state.alert).not.toHaveBeenCalled();
});
it("quietly handles missing startup sessions", async () => {
    state.user.isAuthenticated = false;
    state.initialize.mockResolvedValue({ kind: "signed-out" });
    await initializeWithRecovery(false);
    expect(state.alert).not.toHaveBeenCalled();
    expect(state.logic.errorInitializingApp).toBe("");
    expect(initializationRetry.value).toBeNull();
});
it("offers coalesced retry without discarding session metadata", async () => {
    state.initialize.mockResolvedValueOnce({ kind: "retryable-failure", error: { kind: "transport" } }).mockResolvedValue({ kind: "ready" });
    await initializeWithRecovery(true);
    await vi.dynamicImportSettled();
    expect(initializationRetry.value).toBeTypeOf("function");
    const retry = initializationRetry.value!;
    await Promise.all([retry(), retry()]);
    expect(state.initialize).toHaveBeenCalledTimes(2);
    expect(initializationRetry.value).toBeNull();
    expect(localStorage.removeItem).not.toHaveBeenCalled();
});

it("discards a delayed entity refresh from a previous session", async () => {
    vi.useFakeTimers();
    try {
        const fetchEntity = vi.fn(async () => ({ id: "old-protected-record" }));
        const refresh = createEventRefresh(fetchEntity);
        const pending = refresh("old-id");
        const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
        beginSession();
        await vi.runAllTimersAsync();
        await rejected;
        expect(fetchEntity).not.toHaveBeenCalled();
    }
    finally {
        vi.useRealTimers();
    }
});

it("temporary renewal unavailability suspends expired access without deleting expiry hints", async () => {
    const generation = sessionGeneration();
    const failure = { kind: "http", status: 503, operationId: "Auth_ExchangeToken" };
    expect(recoverSessionFailure(failure, generation)).toBe(true);
    expect(localStorage.removeItem).not.toHaveBeenCalled();
    expect(state.user.isAuthenticated).toBe(false);
    expect(state.navigate).not.toHaveBeenCalled();
    expect(state.alert).not.toHaveBeenCalled();
    expect(state.logic.errorInitializingApp).not.toEqual("");
    await vi.dynamicImportSettled();
    expect(initializationRetry.value).toBeTypeOf("function");
});
