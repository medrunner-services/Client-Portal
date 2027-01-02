<script setup lang="ts">
import type { HttpModels } from "@medrunner/api-sdk";
import type { ChatAction, ChatFeedHandle, ChatMessageRow, ChatRow } from "@medrunner/portal-shared-components";
import type { TrackedChatMessageItem } from "@/@types/types.ts";
import type { ErrorPresentation } from "@/utils/errorDiagnostics";
import { ChatFeed, createUnreadState, updateMessageReferences } from "@medrunner/portal-shared-components";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import GlobalErrorText from "@/components/utils/GlobalErrorText.vue";
import { messageRow, usePortalConversation } from "@/composables/usePortalConversation";
import { useLogicStore } from "@/stores/logicStore";
import { useUserStore } from "@/stores/userStore";
import { errorPresentation } from "@/utils/functions/stringFunctions";
import { subscribeEmergency, subscribeHubState } from "@/utils/medrunnerClient";

export interface Props {
    messages: TrackedChatMessageItem[];
    outgoing?: TrackedChatMessageItem[];
    composerError?: ErrorPresentation;
    validationError?: string;
    emergencyId?: string | null;
    emergencyMembers?: HttpModels.Responder[] | null;
    errorLoadingAdditionalMessages?: ErrorPresentation;
    keepScrollPosition?: boolean;
    user?: HttpModels.Person;
    client?: { id: string | null | undefined; rsiHandle: string | null | undefined; discordId: string | null | undefined };
    isPopupWindow?: boolean;
    editingMessageId?: string;
    isTranscript?: boolean;
    canPin?: boolean;
    readOnly?: boolean;
    mutationsDisabled?: boolean;
    isDeletePending?: (id: string) => boolean;
}
const props = withDefaults(defineProps<Props>(), { isTranscript: false, isPopupWindow: false, readOnly: false });
const emit = defineEmits<{
    loadNewMessages: [];
    editMessage: [id: string, contents: string];
    deleteMessage: [id: string];
    replyMessage: [id: string, author: string];
    typing: [label: string];
    retryMessage: [id: string];
    dismissComposerError: [];
}>();
const { t } = useI18n();
const logicStore = useLogicStore();
const userStore = useUserStore();

const root = ref<HTMLElement>();
const feed = ref<ChatFeedHandle>();
const active = ref(false);
const accessDenied = ref(false);
const operationError = ref<ErrorPresentation>("");
const operationTime = ref(Date.now());
const localUpdates = ref<Record<string, HttpModels.ChatMessage>>({});
const firstUnread = ref<string>();
const unreadRevision = ref(0);
const conversationId = computed(() => props.emergencyId ?? props.messages.find(message => message.emergencyId)?.emergencyId ?? undefined);
const accountId = computed(() => userStore.user.id ?? "");
const { conversation, labels, eventRows, typingLabel } = usePortalConversation(() => ({
    id: conversationId.value,
    accountId: accountId.value,
    active: active.value && !props.isTranscript && !props.readOnly,
    transcript: props.isTranscript,
    accessKey: props.user?.id,
}), (error) => {
    if (typeof error === "object" && error !== null && "status" in error && (error.status === 401 || error.status === 403))
        accessDenied.value = true;
    operationTime.value = Date.now();
    operationError.value = errorPresentation(error, typeof error === "object" && error !== null && "status" in error && error.status === 404 ? t("chat_sourceUnavailable") : undefined);
}, (message) => {
    if (message.id) {
        localUpdates.value = Object.fromEntries(updateMessageReferences([...props.messages, ...Object.values(localUpdates.value)], message)
            .filter(item => item.id).map(item => [item.id!, item]));
    }
});
const { pins, morePins, loadingPins, context } = conversation;
function normalized(message: HttpModels.ChatMessage & { local?: boolean; error?: boolean; sendError?: string }): ChatMessageRow {
    const row = messageRow(message, props.client?.id);
    const identity = props.user?.id === message.senderId ? props.user : props.client?.id === message.senderId ? props.client : props.emergencyMembers?.find(member => member.id === message.senderId);
    return { ...row, author: row.author || identity?.rsiHandle || t(row.staff ? "tracking_chatDefaultStaffName" : "chat_clientName") };
}
const messages = computed(() => (context.value?.data ?? props.messages).map(message => localUpdates.value[message.id ?? ""] ?? message));
const messageRows = computed(() => [...messages.value, ...(props.isTranscript ? [] : props.outgoing ?? [])].map(normalized));
const composerTime = ref(Date.now());
watch(() => [props.composerError, props.validationError], () => {
    composerTime.value = Date.now();
    if (props.composerError || props.validationError)
        void latest();
});
const items = computed<ChatRow[]>(() => [
    ...(accessDenied.value ? [] : [...messageRows.value, ...eventRows.value]),
    ...(!props.isTranscript && props.composerError ? [{ kind: "notice" as const, id: "composer", created: composerTime.value, contents: "" }] : []),
    ...(!props.isTranscript && props.validationError ? [{ kind: "notice" as const, id: "validation", created: composerTime.value, contents: "", dismissible: false }] : []),
    ...(operationError.value && !props.isTranscript ? [{ kind: "notice" as const, id: "operation", created: operationTime.value, contents: "" }] : []),
]);
const pinRows = computed(() => pins.value.map(normalized));
let unread = createUnreadState(accountId.value);
let entered = false;
const unreadCount = computed(() => {
    void unreadRevision.value;
    return unread.unread(conversationId.value ?? "", props.messages.map(normalized)).length;
});
watch([accountId, conversationId, () => props.user?.id], () => {
    let storage: Storage | undefined;
    try {
        storage = localStorage;
    }
    catch { /* Memory-only fallback. */ }
    unread = createUnreadState(accountId.value, storage);
    accessDenied.value = false;
    entered = false;
    firstUnread.value = undefined;
    localUpdates.value = {};
    operationError.value = "";
    unreadRevision.value++;
}, { immediate: true, flush: "sync" });
function isVisible() {
    const element = root.value;
    if (!element || !element.isConnected || !element.getClientRects().length)
        return false;
    const document = element.ownerDocument;
    const box = element.getBoundingClientRect();
    if (document.visibilityState !== "visible" || box.bottom <= 0 || box.top >= (document.defaultView?.innerHeight ?? 0))
        return false;
    const view = document.defaultView!;
    const hit = document.elementFromPoint(Math.max(0, Math.min(view.innerWidth - 1, (box.left + box.right) / 2)), Math.max(0, Math.min(view.innerHeight - 1, (box.top + box.bottom) / 2)));
    return !!hit && element.contains(hit);
}
function viewport(keys: string[]) {
    if (accessDenied.value || props.isTranscript || context.value || !conversationId.value || !isVisible())
        return;
    const live = props.messages.map(normalized);
    if (!entered) {
        firstUnread.value = unread.enter(conversationId.value, live);
        entered = true;
    }
    firstUnread.value ??= unread.unread(conversationId.value, live)[0]?.id;
    unread.reached(conversationId.value, messageRows.value.filter(row => keys.includes(`message:${row.id}`)), true, active.value);
    unreadRevision.value++;
}
function actions(message: ChatMessageRow): ChatAction[] {
    if (props.readOnly || accessDenied.value)
        return [];
    const result = [{ id: "reply", label: t("chat_reply") }];
    if (!props.mutationsDisabled && message.senderId === accountId.value) {
        result.push({ id: "edit", label: t("tracking_editingMessage") });
        result.push({ id: "delete", label: t("chat_delete") });
    }
    if (!props.mutationsDisabled && props.canPin)
        result.push({ id: "pin", label: t(message.pinned ? "chat_unpin" : "chat_pin") });
    return result.map(action => ({ ...action, pending: conversation.pending.value.has(message.id) || !!props.isDeletePending?.(message.id) }));
}
function action(id: string, message: ChatMessageRow) {
    if (id === "retry") {
        emit("retryMessage", message.id);
        return;
    }
    if (id === "reply") {
        emit("replyMessage", message.id, message.author);
    }
    else if (id === "edit") {
        emit("editMessage", message.id, message.contents);
    }
    else if (id === "delete") {
        emit("deleteMessage", message.id);
    }
    else if (id === "pin") {
        const source = messages.value.find(item => item.id === message.id) ?? pins.value.find(item => item.id === message.id);
        if (source)
            void conversation.pin({ ...source, id: message.id, contents: message.contents, created: source.created ?? new Date(), emergencyId: conversationId.value! });
    }
}
async function jump(id: string) {
    if (await feed.value?.jumpTo(id))
        return;
    if (await conversation.source(id)) {
        await nextTick();
        await feed.value?.jumpTo(id);
    }
}
async function latest() {
    conversation.latest();
    await nextTick();
    feed.value?.latest();
}
async function older() {
    if (context.value) {
        await conversation.page("older");
    }
    else if (props.isTranscript) {
        emit("loadNewMessages");
    }
    else {
        const earliest = [...props.messages].filter(message => message.id && message.created && !message.deleted && !("local" in message && message.local)).sort((a, b) => a.created!.getTime() - b.created!.getTime())[0];
        if (earliest?.id)
            await conversation.source(earliest.id);
    }
    await conversation.loadEvents(true);
}
const disposers: (() => void)[] = [];
function visibility() {
    active.value = isVisible();
    if (!active.value)
        conversation.stop();
}
let detachVisibility = () => {};
function bindVisibility() {
    detachVisibility();
    visibility();
    if (!root.value)
        return;
    const document = root.value.ownerDocument;
    document.addEventListener("visibilitychange", visibility);
    const observer = new IntersectionObserver(visibility);
    observer.observe(root.value);
    detachVisibility = () => {
        document.removeEventListener("visibilitychange", visibility);
        observer.disconnect();
    };
}
watch(() => props.isPopupWindow, async () => {
    conversation.stop();
    await nextTick();
    bindVisibility();
});
watch(() => logicStore.openedModalCounter, async () => {
    await nextTick();
    visibility();
});
onMounted(() => {
    bindVisibility();
    const refresh = async () => {
        await conversation.refresh();
    };
    const changed = async ({ id }: { id: string }) => {
        await conversation.messageChanged(id);
    };
    disposers.push(subscribeEmergency({ emergencyUpdate: refresh, deploymentCreate: refresh, teamUpdate: refresh, personUpdate: refresh, chatMessageUpdate: changed, chatMessageDelete: changed }));
    disposers.push(subscribeHubState((event) => {
        if (event.state === "Connected")
            return refresh();
    }, (error) => {
        operationError.value = errorPresentation(error);
    }));
});
onBeforeUnmount(() => {
    detachVisibility();
    disposers.forEach(dispose => dispose());
});
watch(typingLabel, label => emit("typing", label), { immediate: true });
function dismiss(id: string) {
    if (id === "composer")
        emit("dismissComposerError");
    else operationError.value = "";
}
defineExpose({ latest, activity: (text: string) => conversation.activity(text), stop: () => conversation.stop() });
</script>

<template>
    <div ref="root" :class="props.isPopupWindow ? 'h-full min-h-0 flex-1' : 'h-[45vh]'" class="flex flex-col">
        <ChatFeed
            ref="feed" :context-mode="!!context" :items="items" :pins="pinRows" :pin-count="pins.length + (morePins ? 1 : 0)" :more-pins="morePins" :loading-pins="loadingPins"
            :light-theme="!logicStore.darkMode" :transcript="props.isTranscript" :read-only="props.readOnly || accessDenied" :labels="labels" :actions="actions"
            :highlight-id="userStore.user.discordId ?? undefined" :highlight-name="userStore.user.rsiHandle ?? undefined"
            :first-unread-id="firstUnread" :unread-count="unreadCount" @action="action" @jump="jump" @load-older="older"
            @load-pins="conversation.loadPins(true)" @viewport="viewport" @latest="latest" @dismiss="dismiss"
        >
            <template #notice="{ item }">
                <GlobalErrorText :text="item.id === 'composer' ? props.composerError ?? '' : item.id === 'validation' ? props.validationError ?? '' : operationError" :icon="false" />
            </template>
            <template #before>
                <button v-if="context?.newerToken" type="button" class="mr-chat-reply" @click="conversation.page('newer')">
                    {{ t("chat_loadMore") }}
                </button>
                <GlobalErrorText v-if="props.errorLoadingAdditionalMessages" :text="props.errorLoadingAdditionalMessages" />
            </template>
        </ChatFeed>
    </div>
</template>
