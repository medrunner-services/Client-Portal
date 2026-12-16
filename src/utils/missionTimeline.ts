import { ApiEndpoint } from "@medrunner/api-client";
import { api } from "@/utils/medrunnerClient";

export interface DailyMissionCounts {
    date: string;
    client: number;
    responder: number;
    dispatch: number;
    other: number;
}

class MissionTimelineEndpoint extends ApiEndpoint {
    constructor() {
        super(api.emergency.config, api.emergency.tokenManager);
    }

    protected endpoint(): string {
        return "missionTimeline";
    }

    async counts(start?: string, end?: string) {
        const response = await this.getRequest<DailyMissionCounts[]>("/client", {
            start,
            end,
            timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        if (!response.success || !response.data)
            throw response;
        return response.data;
    }
}

export function fetchMissionTimeline(start?: string, end?: string) {
    return new MissionTimelineEndpoint().counts(start, end);
}
