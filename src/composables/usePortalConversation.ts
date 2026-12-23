import type { HttpModels } from "@medrunner/api-sdk";
import type { ChatLabels, ChatMessageRow } from "@medrunner/portal-shared-components";
import { ConversationEventKind, createHubSession } from "@medrunner/api-sdk";
import { conversationEventPresentation, useChatConversation } from "@medrunner/portal-shared-components";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { requireBody } from "@/utils/functions/apiResponseFunctions";
import { api, realtimeOptions } from "@/utils/medrunnerClient";

const clientEventKinds = new Set<number>([
    ConversationEventKind.LeadAccepted,
    ConversationEventKind.LeadWithdrew,
    ConversationEventKind.TeamEmbarked,
    ConversationEventKind.MissionCompleted,
]);
export const isClientConversationEvent = (kind: number | null | undefined): boolean => kind != null && clientEventKinds.has(kind);

export function normalizedMessage(message: HttpModels.ChatMessage) {
    return { ...message, id: requireBody(message.id), created: requireBody(message.created), contents: message.contents ?? "", emergencyId: requireBody(message.emergencyId) };
}
export function messageRow(message: HttpModels.ChatMessage & { local?: boolean; error?: boolean; sendError?: string }, clientId: string | null | undefined): ChatMessageRow {
    return { kind: "message", id: message.id || `local:${message.created?.getTime()}`, created: message.created ?? 0, senderId: message.senderId ?? "", author: message.senderRsiHandle ?? "", staff: !clientId || message.senderId !== clientId, contents: message.contents ?? "", edited: !!message.edited, updated: message.updated ?? undefined, deleted: !!message.deleted, pinned: !!message.pinnedAt, local: !!message.local, error: !!message.error, sendError: message.sendError, reply: message.replyPreview?.id
        ? { id: message.replyPreview.id, author: message.replyPreview.senderRsiHandle, contents: message.replyPreview.contents, deleted: !!message.replyPreview.deleted }
        : undefined };
}
export function usePortalConversation(scope: () => { id?: string; accountId?: string; accessKey?: unknown; transcript?: boolean; active: boolean }, onError: (error: unknown) => void, onMessage?: (message: HttpModels.ChatMessage) => void) {
    const { t } = useI18n();
    const conversation = useChatConversation<ReturnType<typeof normalizedMessage>>({ scope, onError, onMessage, transport: () => createHubSession("IChatHub", realtimeOptions), events: async (id, token) => {
        const page = requireBody(await api.chatmessage.conversation.byEmergencyId(id).events.get({ queryParameters: { paginationToken: token, limit: 50 } }));
        return { data: (page.data ?? []).filter(event => isClientConversationEvent(event.kind)).map(event => ({ id: requireBody(event.id), created: requireBody(event.created), kind: event.kind ?? -1 })), paginationToken: page.paginationToken };
    }, pins: async (id, token) => {
        const page = requireBody(await api.chatmessage.conversation.byEmergencyId(id).pins.get({ queryParameters: { paginationToken: token, limit: 50 } }));
        return { data: (page.data ?? []).map(normalizedMessage), paginationToken: page.paginationToken };
    }, message: async id => normalizedMessage(requireBody(await api.chatmessage.byId(id).get())), context: async (id, token) => {
        const page = requireBody(await api.chatmessage.byId(id).context.get({ queryParameters: { paginationToken: token, limit: 30 } }));
        return { data: (page.data ?? []).map(normalizedMessage), olderToken: page.olderToken, newerToken: page.newerToken };
    }, pin: (id, pinned) => api.chatmessage.byId(id).pin.put({ pinned }) });
    const labels = computed<ChatLabels>(() => ({ more: t("chat_actions"), pinned: t("chat_pinned"), pins: t("chat_pins"), morePins: t("chat_morePins"), loadMore: t("chat_loadMore"), deletedSource: t("chat_deletedSource"), onlyYou: t("chat_onlyYou"), edited: t("tracking_edited"), readMore: t("tracking_readMore"), dismiss: t("chat_dismiss"), deleted: t("tracking_chatMessageDeleted"), unread: t("chat_unread"), latest: t("chat_latest"), empty: t("history_chatTranscriptEmpty"), sending: t("chat_sending"), sendFailed: t("chat_sendFailed"), retrySend: t("chat_retrySend") }));
    const eventRows = computed(() => conversation.events.value.flatMap((event) => {
        const name = Object.entries(ConversationEventKind).find(([, value]) => value === event.kind)?.[0];
        return name ? [{ kind: "system" as const, id: event.id, created: event.created, ...conversationEventPresentation(name), label: t(`chat_event${name}`) }] : [];
    }));
    const typingLabel = computed(() => {
        const snapshot = conversation.typing.value;
        if (snapshot?.clientTyping && snapshot.respondersTyping)
            return t("chat_everyoneTyping");
        return snapshot?.respondersTyping ? t("chat_respondersTyping") : snapshot?.clientTyping ? t("chat_clientTyping") : "";
    });
    return { conversation, labels, eventRows, typingLabel };
}
