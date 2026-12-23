import type { HttpModels } from "@medrunner/api-sdk";
import { DateOnly } from "@medrunner/api-sdk";
import { api } from "@/utils/medrunnerClient";

export type DailyMissionCounts = HttpModels.DailyMissionCounts;
export async function fetchMissionTimeline(start?: string, end?: string) {
    return await api.missiontimeline.client.get({ queryParameters: {
        start: start ? DateOnly.parse(start) : undefined,
        end: end ? DateOnly.parse(end) : undefined,
        timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    } }) ?? [];
}
