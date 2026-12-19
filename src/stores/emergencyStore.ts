import type { HttpModels } from "@medrunner/api-sdk";
import type { TrackedChatMessageItem } from "@/@types/types.ts";
import type { Page } from "@/utils/functions/apiResponseFunctions";

import { defineStore } from "pinia";
import { ref } from "vue";

import { normalizePage, requireBody } from "@/utils/functions/apiResponseFunctions";
import { createEventRefresh } from "@/utils/functions/eventRefreshFunctions.ts";
import { api } from "@/utils/medrunnerClient";

export const useEmergencyStore = defineStore("emergency", () => {
    const trackedEmergency = ref<HttpModels.Emergency>();
    const trackedEmergencyMessages = ref<TrackedChatMessageItem[]>([]);
    const trackedEmergencyTeamDetails = ref<HttpModels.TeamDetails>();
    const isTrackedEmergencyCanceled = ref(false);

    function resetTrackedEmergency(): void {
        trackedEmergency.value = undefined;
        trackedEmergencyTeamDetails.value = undefined;
        trackedEmergencyMessages.value = [];
        isTrackedEmergencyCanceled.value = false;
    }

    async function fetchEmergency(id: string | null | undefined): Promise<HttpModels.Emergency> {
        const response = await api.emergency.byEmergencyId(requireBody(id)).get();

        return requireBody(response);
    }

    // Websocket events for one emergency can arrive through more than one delivery path.
    const refreshEmergencyForEvent = createEventRefresh(fetchEmergency);

    async function fetchEmergencies(ids: string[]): Promise<HttpModels.Emergency[]> {
        const response = await api.emergency.bulk.get({ queryParameters: { id: ids } });

        return requireBody(response);
    }

    async function fetchEmergencyTeamDetail(id: string | null | undefined): Promise<HttpModels.TeamDetails> {
        const response = await api.emergency.byEmergencyId(requireBody(id)).teamDetails.get();

        return requireBody(response);
    }

    async function createEmergency(emergency: HttpModels.NewEmergencyRequest): Promise<HttpModels.Emergency> {
        const response = await api.emergency.post(emergency);

        return requireBody(response);
    }

    async function cancelEmergency(id: string | null | undefined, reason: number): Promise<void> {
        await api.emergency.byEmergencyId(requireBody(id)).cancelWithReason.post({ reason });
    }

    async function rateCompletedEmergency(id: string | null | undefined, rating: number, remarks?: string): Promise<void> {
        await api.emergency.byEmergencyId(requireBody(id)).rate.post({ rating, remarks });
    }

    async function fetchChatMessage(id: string | null | undefined): Promise<HttpModels.ChatMessage> {
        const response = await api.chatMessage.byId(requireBody(id)).get();

        return requireBody(response);
    }

    async function sendEmergencyMessage(chatMessageRequest: HttpModels.NewMessageRequest): Promise<HttpModels.ChatMessage> {
        const response = await api.chatMessage.post(chatMessageRequest);

        return requireBody(response);
    }

    async function updateEmergencyMessage(id: string | null | undefined, contents: string): Promise<void> {
        await api.chatMessage.byId(requireBody(id)).put({ contents });
    }

    async function deleteEmergencyMessage(id: string | null | undefined): Promise<void> {
        await api.chatMessage.byId(requireBody(id)).delete();
    }

    async function fetchChatHistory(id: string | null | undefined, token?: string): Promise<Page<HttpModels.ChatMessage>> {
        const response = await api.chatMessage.conversation.byEmergencyId(requireBody(id)).get({ queryParameters: { limit: 50, paginationToken: token } });

        return normalizePage(response);
    }

    return {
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
