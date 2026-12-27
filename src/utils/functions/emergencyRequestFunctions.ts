import type { HttpModels } from "@medrunner/api-sdk";
import { ThreatLevel } from "@medrunner/api-sdk";

import { getSelectableAlertLocations } from "@/utils/functions/locationFunctions.ts";

/** Raw form values used to construct a current emergency request. */
export interface EmergencyRequestInput {
    locationId: string;
    threatLevel: string;
    rsiHandle: string;
}

/**
 * Submits the exact public request contract through the caller-provided API action.
 *
 * The current location tree is accepted at this boundary so submission eligibility
 * can be decided from the latest settings rather than from rendered option state.
 */
export async function submitEmergencyRequest<T>(
    locations: HttpModels.Location[],
    input: EmergencyRequestInput,
    createEmergency: (request: HttpModels.NewEmergencyRequest) => Promise<T>,
): Promise<T | undefined> {
    const isLocationCurrentlySelectable = getSelectableAlertLocations(locations)
        .some(option => option.id === input.locationId);

    if (!isLocationCurrentlySelectable) {
        return undefined;
    }

    const threatLevel = Number(input.threatLevel);
    if (threatLevel !== ThreatLevel.Unknown && threatLevel !== ThreatLevel.Low
        && threatLevel !== ThreatLevel.Medium && threatLevel !== ThreatLevel.High) {
        return undefined;
    }

    const payload: HttpModels.NewEmergencyRequest = {
        locationId: input.locationId,
        threatLevel,
        rsiHandle: input.rsiHandle || null,
    };

    return createEmergency(payload);
}
