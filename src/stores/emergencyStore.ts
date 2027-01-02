import type { HttpModels } from "@medrunner/api-sdk";
import type { TrackedChatMessageItem } from "@/@types/types.ts";
import type { Page } from "@/utils/functions/apiResponseFunctions";
import { ChatWindowState } from "@medrunner/api-sdk";

import { defineStore } from "pinia";
import { ref } from "vue";
import { normalizePage, requireBody } from "@/utils/functions/apiResponseFunctions";

import { createEventRefresh } from "@/utils/functions/eventRefreshFunctions.ts";
import { fetchAllPaginatedResponse } from "@/utils/functions/fetchFunctions";
import { api } from "@/utils/medrunnerClient";
import { isCurrentSession, sessionGeneration } from "@/utils/sessionLifecycle";

export const useEmergencyStore = defineStore("emergency", () => {
    const followUpConversations = ref<HttpModels.Emergency[]>([]);
    const completionDismissed = ref(false);
    const trackedEmergency = ref<HttpModels.Emergency>();
    const trackedEmergencyMessages = ref<TrackedChatMessageItem[]>([]);
    const trackedEmergencyTeamDetails = ref<HttpModels.TeamDetails>();
    const isTrackedEmergencyCanceled = ref(false);

    function resetTrackedEmergency(): void {
        followUpConversations.value = [];
        completionDismissed.value = false;
        trackedEmergency.value = undefined;
        trackedEmergencyTeamDetails.value = undefined;
        trackedEmergencyMessages.value = [];
        isTrackedEmergencyCanceled.value = false;
    }

    async function fetchEmergency(id: string | null | undefined): Promise<HttpModels.Emergency> {
        const response = await api.emergency.byEmergencyId(requireBody(id)).get();

        return requireBody(response);
    }

    async function fetchFollowUp(limit: number, paginationToken?: string): Promise<Page<HttpModels.Emergency>> {
        return normalizePage(await api.chatmessage.followup.get({ queryParameters: { limit, paginationToken } }));
    }

    function trackConversation(alert: HttpModels.Emergency): void {
        if (trackedEmergency.value?.id !== alert.id) {
            trackedEmergencyMessages.value = [];
            trackedEmergencyTeamDetails.value = undefined;
            completionDismissed.value = !!alert.rating;
        }
        trackedEmergency.value = alert;
        followUpConversations.value = followUpConversations.value.filter(existing => existing.id !== alert.id);
        if (alert.chatWindow?.state === ChatWindowState.FollowUp)
            followUpConversations.value.unshift(alert);
    }

    async function restoreConversation(activeId?: string | null): Promise<void> {
        const generation = sessionGeneration();
        const followUp = (await fetchAllPaginatedResponse(fetchFollowUp)).data;
        const alert = activeId ? await fetchEmergency(activeId) : followUp[0];
        if (!isCurrentSession(generation))
            return;
        followUpConversations.value = followUp;
        if (alert)
            trackConversation(alert);
    }

    // Websocket events for one emergency can arrive through more than one delivery path.
    const refreshEmergencyForEvent = createEventRefresh(fetchEmergency);

    async function fetchEmergencies(ids: string[]): Promise<HttpModels.Emergency[]> {
        const response = await api.emergency.bulk.get({ queryParameters: { id: ids } });

        return requireBody(response);
    }

    async function fetchEmergencyTeamDetail(id: string | null | undefined): Promise<HttpModels.TeamDetails> {
        const response = await api.emergency.byEmergencyId(requireBody(id)).teamdetails.get();

        return requireBody(response);
    }

    async function createEmergency(emergency: HttpModels.NewEmergencyRequest): Promise<HttpModels.Emergency> {
        const response = await api.emergency.post(emergency);

        return requireBody(response);
    }

    async function cancelEmergency(id: string | null | undefined, reason: number): Promise<void> {
        await api.emergency.byEmergencyId(requireBody(id)).cancelwithreason.post({ reason });
    }

    async function rateCompletedEmergency(id: string | null | undefined, rating: number, remarks?: string): Promise<void> {
        await api.emergency.byEmergencyId(requireBody(id)).rate.post({ rating, remarks });
    }

    async function fetchChatMessage(id: string | null | undefined): Promise<HttpModels.ChatMessage> {
        const response = await api.chatmessage.byId(requireBody(id)).get();

        return requireBody(response);
    }

    async function sendEmergencyMessage(chatMessageRequest: HttpModels.NewMessageRequest): Promise<HttpModels.ChatMessage> {
        const response = await api.chatmessage.post(chatMessageRequest);

        return requireBody(response);
    }

    async function updateEmergencyMessage(id: string | null | undefined, contents: string): Promise<void> {
        await api.chatmessage.byId(requireBody(id)).put({ contents });
    }

    async function deleteEmergencyMessage(id: string | null | undefined): Promise<void> {
        await api.chatmessage.byId(requireBody(id)).delete();
    }

    async function fetchChatHistory(id: string | null | undefined, token?: string): Promise<Page<HttpModels.ChatMessage>> {
        const response = await api.chatmessage.conversation.byEmergencyId(requireBody(id)).get({ queryParameters: { limit: 50, paginationToken: token } });

        return normalizePage(response);
    }

    return {
        followUpConversations,
        completionDismissed,
        trackConversation,
        restoreConversation,
        trackedEmergency,
        isTrackedEmergencyCanceled,
        trackedEmergencyMessages,
        trackedEmergencyTeamDetails,
        resetTrackedEmergency,
        fetchEmergency,
        refreshEmergencyForEvent,
        fetchEmergencies,
        fetchEmergencyTeamDetail,
        createEmergency,
        cancelEmergency,
        rateCompletedEmergency,
        sendEmergencyMessage,
        updateEmergencyMessage,
        deleteEmergencyMessage,
        fetchChatHistory,
        fetchChatMessage,
    };
});
