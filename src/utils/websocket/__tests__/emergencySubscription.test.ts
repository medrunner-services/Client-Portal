import { expect, it, vi } from "vitest";
import { subscribeToEmergencyEvents } from "@/utils/websocket/emergencySubscription.ts";

it("preserves decoded callback identity and disposes its owned SDK subscription", () => {
    const cleanup = vi.fn();
    const register = vi.fn(() => cleanup);
    const onCreate = vi.fn(async () => {});
    const onUpdate = vi.fn(async () => {});
    const dispose = subscribeToEmergencyEvents(register, { onCreate, onUpdate });
    expect(register).toHaveBeenCalledExactlyOnceWith({ emergencyCreate: onCreate, emergencyUpdate: onUpdate });
    dispose();
    expect(cleanup).toHaveBeenCalledOnce();
});
