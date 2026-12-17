import type { HttpModels } from "@medrunner/api-sdk";
import { LocationType, ThreatLevel } from "@medrunner/api-sdk";
import { expect, it, vi } from "vitest";

import { getSelectableAlertLocations } from "@/utils/functions/locationFunctions.ts";

const emergencyRequestFunctions = await import(new URL("../emergencyRequestFunctions.ts", import.meta.url).href)
    .catch(() => undefined);

function location(
    id: string,
    name: string,
    children: HttpModels.Location[] = [],
    overrides: Partial<HttpModels.Location> = {},
): HttpModels.Location {
    return {
        id,
        name,
        type: LocationType.Moon,
        children,
        enabled: true,
        visibleForAlertSubmissions: true,
        alertLocation: true,
        characteristics: [],
        ...overrides,
    };
}

function configuredLocations(daymarOverrides: Partial<HttpModels.Location> = {}): HttpModels.Location[] {
    return [
        location("stanton", "Stanton", [
            location("crusader", "Crusader", [
                location("daymar", "Daymar", [], daymarOverrides),
            ], {
                alertLocation: false,
                visibleForAlertSubmissions: false,
            }),
        ], { type: LocationType.System }),
    ];
}

it("exports the emergency request submission boundary", () => {
    expect(emergencyRequestFunctions).toBeDefined();
});

it("submits the exact request when the selected ID remains eligible", async () => {
    const createEmergency = vi.fn(async (request: HttpModels.NewEmergencyRequest) => request);

    await emergencyRequestFunctions?.submitEmergencyRequest(
        configuredLocations(),
        {
            locationId: "daymar",
            threatLevel: ThreatLevel.Medium.toString(),
            rsiHandle: "",
        },
        createEmergency,
    );

    expect(createEmergency).toHaveBeenCalledExactlyOnceWith({
        locationId: "daymar",
        threatLevel: ThreatLevel.Medium,
        rsiHandle: null,
    });
});

it("does not submit without the required location selection", async () => {
    const createEmergency = vi.fn(async (request: HttpModels.NewEmergencyRequest) => request);

    const result = await emergencyRequestFunctions?.submitEmergencyRequest(
        configuredLocations(),
        {
            locationId: "",
            threatLevel: ThreatLevel.Low.toString(),
            rsiHandle: "RescueMe",
        },
        createEmergency,
    );

    expect(result).toBeUndefined();
    expect(createEmergency).not.toHaveBeenCalled();
});

it("does not submit an ID removed by a settings refresh after selection", async () => {
    const [selectedOption] = getSelectableAlertLocations(configuredLocations());
    const refreshedLocations = configuredLocations({ visibleForAlertSubmissions: false });
    const createEmergency = vi.fn(async (request: HttpModels.NewEmergencyRequest) => request);

    const result = await emergencyRequestFunctions?.submitEmergencyRequest(
        refreshedLocations,
        {
            locationId: selectedOption.id,
            threatLevel: ThreatLevel.Unknown.toString(),
            rsiHandle: "",
        },
        createEmergency,
    );

    expect(result).toBeUndefined();
    expect(createEmergency).not.toHaveBeenCalled();
});
