import { expect, it, vi } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import EmergencyTracking from "../EmergencyTracking.vue";

const state = vi.hoisted(() => ({ rate: null as number | string | null }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/stores/logicStore.ts", () => ({ useLogicStore: () => ({}) }));
vi.mock("@/stores/emergencyStore", () => ({ useEmergencyStore: () => ({
    trackedEmergency: { id: "fixture", status: 1, threatLevel: 1, respondingTeams: [], respondingTeam: { staff: [
        { id: "one", class: 1, rsiHandle: "One" },
        { id: "two", class: 1, rsiHandle: "Two" },
        { id: "three", class: 1, rsiHandle: "Three" },
    ] } },
    trackedEmergencyTeamDetails: { stats: [], aggregatedSuccessRate: state.rate },
}) }));
vi.mock("@/utils/functions/getStringsFunctions.ts", () => ({ getEmergencyStatusSubtitle: () => "", getEmergencyStatusTitle: () => "", getThreatString: () => "" }));
vi.mock("@/components/utils/LocationDisplay.vue", () => ({ default: { render: () => null } }));
vi.mock("@/components/Modals/CancelEmergencyModal.vue", () => ({ default: { render: () => null } }));
vi.mock("@/components/Emergency/EmergencyResponderStaffName.vue", () => ({ default: { render: () => null } }));

it.each([
    [null, undefined],
    [-1, undefined],
    [0, "0%"],
    [0.25, "25%"],
    [1, "100%"],
    ["0.5", "50%"],
])("renders aggregated rate %s without treating unavailable data as zero", async (rate, expected) => {
    state.rate = rate;
    const html = await renderToString(createSSRApp(EmergencyTracking));
    if (expected === undefined) {
        expect(html).not.toContain("tracking_responderSuccessRate");
    }
    else {
        expect(html).toContain(expected);
        expect(html).toContain("tracking_responderSuccessRate");
    }
});
