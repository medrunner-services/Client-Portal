import { MissionStatus } from "@medrunner/api-sdk";
import { expect, it, vi } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import EmergencyTracking from "../EmergencyTracking.vue";

const state = vi.hoisted(() => ({ status: 1 as number }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/i18n.ts", async () => {
    const { default: messages } = await import("@/locales/en-US.json");
    return { i18n: { global: { t: (key: string) => messages[key as keyof typeof messages] ?? key } } };
});
vi.mock("@/stores/logicStore.ts", () => ({ useLogicStore: () => ({}) }));
vi.mock("@/stores/emergencyStore", () => ({ useEmergencyStore: () => ({
    trackedEmergency: { id: "triage-fixture", status: state.status, respondingTeams: [], respondingTeam: { staff: [] } },
}) }));
vi.mock("@/components/utils/LocationDisplay.vue", () => ({ default: { render: () => null } }));
vi.mock("@/components/Modals/CancelEmergencyModal.vue", () => ({ default: { render: () => null } }));

it("updates tracking and cancellation from Received through Triage to embarkation", async () => {
    for (const [status, cancelable, text] of [
        [MissionStatus.Received, true, "Message received"],
        [MissionStatus.Triage, true, "Your emergency is being assessed"],
        [MissionStatus.InProgress, false, "Help is on the way"],
    ] as const) {
        state.status = status;
        const html = await renderToString(createSSRApp(EmergencyTracking));
        const cancel = [...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)].find(([button]) => button.includes("tracking_cancelButton"))?.[0];
        expect(html).toContain(text);
        expect(cancel).toBeDefined();
        expect(/\sdisabled(?:="[^"]*")?(?:\s|>)/.test(cancel ?? "")).toBe(!cancelable);
        if (status === MissionStatus.Triage) {
            expect(html).toContain("Our staff are reviewing your emergency");
            expect(html).not.toContain("Help is on the way");
            expect(cancel).not.toContain("tracking_titleNoCancel");
        }
    }
});
