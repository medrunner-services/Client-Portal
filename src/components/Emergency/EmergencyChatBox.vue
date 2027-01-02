<script setup lang="ts">
import type { HttpModels } from "@medrunner/api-sdk";
import type { ErrorPresentation } from "@/utils/errorDiagnostics";
import { InformationCircleIcon as InformationCircleSolidIcon, PaperAirplaneIcon as PaperAirplaneSolidIcon } from "@heroicons/vue/24/solid";
import { ChatWindowState, Class } from "@medrunner/api-sdk";
import { ChatTypingIndicator, mentionsUser, useChatAvailability, useChatOutbox } from "@medrunner/portal-shared-components";

import { HubConnectionState } from "@microsoft/signalr";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { useRouter } from "vue-router";
import { AlertColors, MessageNotification } from "@/@types/types.ts";
import ChatMessagesContainer from "@/components/Emergency/ChatMessagesContainer.vue";
import GlobalButton from "@/components/utils/GlobalButton.vue";
import GlobalCard from "@/components/utils/GlobalCard.vue";
import GlobalErrorText from "@/components/utils/GlobalErrorText.vue";
import GlobalTextAreaInput from "@/components/utils/GlobalTextAreaInput.vue";
import { useDocumentPictureInPicture } from "@/composables/documentPictureInPicture.ts";
import { useAlertStore } from "@/stores/alertStore.ts";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { useLogicStore } from "@/stores/logicStore.ts";
import { useUserStore } from "@/stores/userStore";
import { timestampMillis } from "@/utils/functions/dateTimeFunctions.ts";
import { sendBrowserNotification } from "@/utils/functions/notificationFunctions.ts";
import { errorPresentation, replaceAtMentions } from "@/utils/functions/stringFunctions.ts";
import { subscribeEmergency, subscribeHubState } from "@/utils/medrunnerClient";

const props = withDefaults(defineProps<Props>(), {
    isPopupWindow: false,
});
const { t } = useI18n();
const emergencyStore = useEmergencyStore();
const userStore = useUserStore();
const router = useRouter();
const alertStore = useAlertStore();
const logicStore = useLogicStore();

const { canCompose, refresh: refreshChatWindow } = useChatAvailability(() => ({
    accountId: userStore.user.id,
    id: emergencyStore.trackedEmergency?.id,
    window: emergencyStore.trackedEmergency?.chatWindow,
    open: emergencyStore.trackedEmergency?.chatWindow?.state === ChatWindowState.Active || emergencyStore.trackedEmergency?.chatWindow?.state === ChatWindowState.FollowUp,
}), async () => {
    const accountId = userStore.user.id;
    const id = emergencyStore.trackedEmergency?.id;
    if (!id)
        return;
    const alert = await emergencyStore.fetchEmergency(id);
    if (userStore.user.id === accountId && emergencyStore.trackedEmergency?.id === id)
        emergencyStore.trackConversation(alert);
});

const inputMessage = ref("");
const chatMessagesRef = ref<InstanceType<typeof ChatMessagesContainer>>();
const typingLabel = ref("");
const sending = ref(false);
const replyingTo = ref<{ id: string; author: string }>();
const deletingIds = ref(new Set<string>());
const errorSendingMessage = ref<ErrorPresentation>("");
const errorLoadingMessages = ref<ErrorPresentation>("");
const editingMessageId = ref<string | undefined>();
const originalEditedMessage = ref<string>();
const messageInputRef = ref<InstanceType<typeof GlobalTextAreaInput>>();
let chatPopOutWindow: Window | null = null;

// Always-on-top chat (MRS-11): the chat below is teleported into a Document PiP window while open.
const pictureInPicture = useDocumentPictureInPicture({ width: 420, height: 640 });
/** True when the chat should stretch to fill its window (pop-out route or PiP) instead of the page card. */
const fillsWindow = computed(() => props.isPopupWindow || pictureInPicture.container.value !== null);
// Key labels in the input hint use v-text: the linter forces line breaks around element text, which render as spaces inside <kbd>.
const outboxScope = () => `${userStore.user.id}:${emergencyStore.trackedEmergency?.id}`;
const outbox = useChatOutbox<HttpModels.ChatMessage, HttpModels.ChatMessage>({
    scope: outboxScope,
    send: draft => emergencyStore.sendEmergencyMessage({ emergencyId: draft.emergencyId, contents: draft.contents, replyToMessageId: draft.replyToMessageId }),
    onDelivered: (message) => {
        if (!message.id || !message.created || !message.emergencyId)
            throw new Error(t("error_sendingMessage"));
        if (!emergencyStore.trackedEmergencyMessages.some(item => item.id === message.id))
            emergencyStore.trackedEmergencyMessages.push(message);
    },
    failure: (error) => {
        void refreshChatWindow();
        const presentation = errorPresentation(error, t("error_sendingMessage"));
        return typeof presentation === "string" ? presentation : presentation.message;
    },
});
watch(outboxScope, () => {
    sending.value = false;
    errorSendingMessage.value = "";
});
const keyBadgeClass = "rounded-sm border border-gray-300 px-1 font-mono dark:border-gray-600";

async function openPictureInPicture() {
    try {
        await pictureInPicture.open();
        await nextTick(() => {
            messageInputRef.value?.focus();
        });
    }
    catch (error: any) {
        alertStore.newAlert(AlertColors.RED, errorPresentation(error, t("error_pipChat")));
    }
}

export interface Props {
    isPopupWindow?: boolean;
}

const subscriptionDisposers: (() => void)[] = [];
let disposed = false;
onBeforeUnmount(() => {
    disposed = true;
    subscriptionDisposers.forEach(dispose => dispose());
});
let historyRequest = 0;
async function loadCurrentMessages() {
    const id = emergencyStore.trackedEmergency?.id;
    const current = ++historyRequest;
    if (!id)
        return;
    try {
        const page = await emergencyStore.fetchChatHistory(id);
        if (disposed || current !== historyRequest || emergencyStore.trackedEmergency?.id !== id)
            return;
        emergencyStore.trackedEmergencyMessages = [...new Map([...page.data, ...emergencyStore.trackedEmergencyMessages].map(message => [message.id || message.created?.getTime(), message])).values()];
    }
    catch (error) {
        if (!disposed && current === historyRequest)
            errorLoadingMessages.value = errorPresentation(error);
    }
}
watch([() => emergencyStore.trackedEmergency?.id, () => userStore.user.id], () => {
    historyRequest++;
    emergencyStore.trackedEmergencyMessages = [];
    errorLoadingMessages.value = "";
    void loadCurrentMessages();
}, { immediate: true, flush: "sync" });
onMounted(() => {
    subscriptionDisposers.push(subscribeEmergency({ chatMessageCreate: async (message) => {
        const requestAccount = userStore.user.id;
        try {
            const newMessage = await emergencyStore.fetchChatMessage(message.id);
            if (disposed || userStore.user.id !== requestAccount)
                return;

            if (
                !disposed && emergencyStore.trackedEmergency
                && newMessage.emergencyId === emergencyStore.trackedEmergency.id
                && !emergencyStore.trackedEmergencyMessages.some(trackedMessage => trackedMessage.id === message.id)
            ) {
                emergencyStore.trackedEmergencyMessages.push(newMessage);

                const bodyNotification = replaceAtMentions(
                    newMessage.contents,
                    newMessage.senderId,
                    false,
                    emergencyStore.trackedEmergency.respondingTeam?.allMembers,
                    userStore.user,
                );
                const notificationTag = `chatMessageCreate-${newMessage.id}`;

                if (newMessage.senderId !== userStore.user.id) {
                    if (userStore.syncedSettings.chatMessageNotification === MessageNotification.ALL) {
                        await sendBrowserNotification(t("tracking_newMessage"), notificationTag, bodyNotification, () => {
                            window.focus();
                            void router.push({ name: "emergency" });
                        });
                    }
                    else if (userStore.syncedSettings.chatMessageNotification === MessageNotification.PING) {
                        if (
                            (Boolean(userStore.user.rsiHandle) && newMessage.contents?.includes(`@${userStore.user.rsiHandle}`))
                            || mentionsUser(newMessage.contents, userStore.user.discordId)
                        ) {
                            await sendBrowserNotification(t("tracking_newMessage"), notificationTag, bodyNotification, () => {
                                window.focus();
                                void router.push({ name: "emergency" });
                            });
                        }
                    }
                }
            }
        }
        catch (_e) {
            alertStore.newAlert(AlertColors.RED, errorPresentation(_e, t("error_globalLoading")), false, "warning", 5000);
        }
    } }));

    subscriptionDisposers.push(subscribeEmergency({ chatMessageUpdate: async (message) => {
        const requestAccount = userStore.user.id;
        try {
            const updatedMessage = await emergencyStore.fetchChatMessage(message.id);
            if (disposed || userStore.user.id !== requestAccount)
                return;

            if (!disposed && updatedMessage.emergencyId === emergencyStore.trackedEmergency?.id) {
                const messageIndex = emergencyStore.trackedEmergencyMessages.findIndex(message => message.id === updatedMessage.id);

                if (messageIndex !== -1) {
                    emergencyStore.trackedEmergencyMessages[messageIndex] = updatedMessage;
                }
            }
        }
        catch (_e) {
            alertStore.newAlert(AlertColors.RED, errorPresentation(_e, t("error_globalLoading")), false, "warning", 5000);
        }
    } }));

    subscriptionDisposers.push(subscribeHubState(async ({ state }) => {
        if (state !== HubConnectionState.Connected)
            return;
        await refreshChatWindow();
        await loadCurrentMessages();
    }, error => alertStore.newAlert(AlertColors.RED, errorPresentation(error, t("error_globalLoading")), false, "warning", 5000)));
});

const isInvalidChatInput = computed(() => {
    if (inputMessage.value) {
        return inputMessage.value.length > 4000;
    }
    else {
        return false;
    }
});

async function sendMessage() {
    const message = inputMessage.value;
    const emergencyId = emergencyStore.trackedEmergency?.id;
    if (sending.value || !message.trim() || message.length > 4000 || !emergencyId || !canCompose.value)
        return;
    const currentScope = outboxScope();
    const editing = editingMessageId.value;
    errorSendingMessage.value = "";
    sending.value = true;
    chatMessagesRef.value?.stop();
    try {
        if (editing) {
            if (originalEditedMessage.value !== message)
                await emergencyStore.updateEmergencyMessage(editing, message);
            if (currentScope === outboxScope())
                escapeEditingMessage();
        }
        else {
            const replyToMessageId = replyingTo.value?.id;
            replyingTo.value = undefined;
            inputMessage.value = "";
            const delivery = outbox.send({ emergencyId, senderId: userStore.user.id, senderRsiHandle: userStore.user.rsiHandle, senderClass: Class.None, contents: message, replyToMessageId, deleted: false, edited: false });
            void chatMessagesRef.value?.latest();
            await delivery;
        }
    }
    catch (error) {
        if (currentScope === outboxScope()) {
            errorSendingMessage.value = errorPresentation(error, t("error_sendingMessage"));
            void chatMessagesRef.value?.latest();
        }
    }
    finally {
        if (currentScope === outboxScope()) {
            sending.value = false;
            await nextTick();
            messageInputRef.value?.focus();
        }
    }
}
async function retryMessage(id: string) {
    if (sending.value || !canCompose.value)
        return;
    const currentScope = outboxScope();
    sending.value = true;
    try {
        await outbox.retry(id);
    }
    finally {
        if (currentScope === outboxScope())
            sending.value = false;
    }
}

async function handleDeleteMessage(id: string) {
    if (deletingIds.value.has(id))
        return;
    deletingIds.value = new Set([...deletingIds.value, id]);
    try {
        await emergencyStore.deleteEmergencyMessage(id);
    }
    catch (error: any) {
        alertStore.newAlert(AlertColors.YELLOW, errorPresentation(error, t("error_deletingChatMessage")));
    }
    finally {
        const next = new Set(deletingIds.value);
        next.delete(id);
        deletingIds.value = next;
    }
}

async function handleEditMessage(id: string, content: string) {
    if (emergencyStore.trackedEmergency?.isComplete)
        return;
    replyingTo.value = undefined;
    chatMessagesRef.value?.stop();
    inputMessage.value = content;
    originalEditedMessage.value = content;
    editingMessageId.value = id;

    await nextTick(() => {
        messageInputRef.value?.focus();
    });
}

function escapeEditingMessage() {
    replyingTo.value = undefined;
    chatMessagesRef.value?.stop();
    inputMessage.value = "";
    errorSendingMessage.value = "";
    originalEditedMessage.value = undefined;
    editingMessageId.value = undefined;
}

async function editLastMessage(event?: KeyboardEvent) {
    if (inputMessage.value || emergencyStore.trackedEmergency?.isComplete)
        return;
    event?.preventDefault();
    const lastMessage = emergencyStore.trackedEmergencyMessages
        .filter(message => message.senderId === userStore.user.id)
        .filter(message => !message.deleted)
        .sort((a, b) => timestampMillis(b.created) - timestampMillis(a.created))[0];

    if (lastMessage?.id && lastMessage.contents != null) {
        await handleEditMessage(lastMessage.id, lastMessage.contents);
    }
}

function popOutChatWindow() {
    chatPopOutWindow = window.open(`/popout/chat`, "ChatPopup", "width=900,height=900,popup=true");
    logicStore.isChatHidden = true;

    if (chatPopOutWindow) {
        const checkWindowClosed = setInterval(() => {
            if (chatPopOutWindow && chatPopOutWindow.closed) {
                logicStore.isChatHidden = false;
                clearInterval(checkWindowClosed);
            }
        }, 1000);
    }
}
watch(() => emergencyStore.trackedEmergency?.id, () => {
    if (editingMessageId.value)
        escapeEditingMessage();
    replyingTo.value = undefined;
    typingLabel.value = "";
    chatMessagesRef.value?.stop();
});

watch(() => userStore.user.id, escapeEditingMessage);
watch(canCompose, (open) => {
    if (!open) {
        typingLabel.value = "";
        chatMessagesRef.value?.stop();
    }
});

async function replyMessage(id: string, author: string) {
    if (!canCompose.value)
        return;
    editingMessageId.value = undefined;
    replyingTo.value = { id, author };
    await nextTick();
    messageInputRef.value?.focus();
}
</script>

<template>
    <div :class="props.isPopupWindow ? 'h-full' : ''">
        <div v-if="!props.isPopupWindow" class="mb-8 flex min-h-11 items-center justify-between">
            <h2 class="font-Mohave text-2xl font-semibold uppercase">
                {{ t("tracking_chatTitle") }}
            </h2>
            <div v-if="!logicStore.isChatHidden && !pictureInPicture.container.value" class="flex items-center gap-4">
                <button
                    v-if="pictureInPicture.isSupported"
                    type="button"
                    :title="t('tracking_pipChatHint')"
                    :disabled="pictureInPicture.isOpening.value"
                    class="
                        flex cursor-pointer items-center gap-2 rounded-lg border border-primary-600 px-3 py-1.5 text-sm font-semibold text-primary-600
                        hover:bg-gray-50
                        disabled:cursor-wait disabled:opacity-50
                        dark:border-red-700 dark:text-red-700
                        dark:hover:bg-gray-700
                    "
                    @click="openPictureInPicture()"
                >
                    <svg
                        class="size-5"
                        aria-hidden="true"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <path
                            stroke="currentColor"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M20 12V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h5m3-5h7v6h-7v-6Z"
                        />
                    </svg>
                    {{ t("tracking_pipChat") }}
                </button>
                <svg
                    class="
                        size-6 cursor-pointer text-gray-900
                        dark:text-white
                    "
                    aria-hidden="true"
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    fill="none"
                    viewBox="0 0 24 24"
                    @click="popOutChatWindow"
                >
                    <path
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M18 14v4.833A1.166 1.166 0 0 1 16.833 20H5.167A1.167 1.167 0 0 1 4 18.833V7.167A1.166 1.166 0 0 1 5.167 6h4.618m4.447-2H20v5.768m-7.889 2.121 7.778-7.778"
                    />
                </svg>
            </div>
        </div>

        <!--
            Every alert walks the client through the always-on-top chat: they are about to return to
            the game, which is exactly when they start missing messages.
        -->
        <div
            v-if="!props.isPopupWindow && !logicStore.isChatHidden && !pictureInPicture.container.value"
            class="
                mb-4 rounded-lg bg-gray-100 p-4 text-sm
                dark:bg-gray-900
            "
        >
            <template v-if="pictureInPicture.isSupported">
                <p class="font-semibold">
                    {{ t("tracking_pipGuideTitle") }}
                </p>
                <ol class="mt-2 list-inside list-decimal space-y-1">
                    <li>{{ t("tracking_pipGuideStep1", { button: t("tracking_pipChat") }) }}</li>
                    <li>{{ t("tracking_pipGuideStep2") }}</li>
                    <li>{{ t("tracking_pipGuideStep3") }}</li>
                </ol>
                <GlobalButton class="mt-3" :disabled="pictureInPicture.isOpening.value" @click="openPictureInPicture()">
                    {{ t("tracking_pipChat") }}
                </GlobalButton>
            </template>
            <p v-else>
                {{ t("tracking_pipGuideUnsupported") }}
            </p>
        </div>

        <GlobalCard padding="p-0" class="overflow-hidden" :class="props.isPopupWindow ? 'h-full' : 'mt-4'">
            <div v-if="errorLoadingMessages" class="flex w-full items-center justify-center">
                <GlobalErrorText :text="errorLoadingMessages" />
            </div>

            <div v-else-if="pictureInPicture.container.value" class="flex w-full flex-col items-center justify-center gap-4">
                <p class="font-semibold">
                    {{ t("tracking_infoPipChat") }}
                </p>

                <GlobalButton @click="pictureInPicture.close()">
                    {{ t("tracking_showChat") }}
                </GlobalButton>
            </div>

            <div v-else-if="logicStore.isChatHidden" class="flex w-full flex-col items-center justify-center gap-4">
                <div class="flex items-center font-semibold">
                    <svg
                        class="
                            mr-4 size-5 text-gray-900
                            dark:text-white
                        "
                        aria-hidden="true"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            fill-rule="evenodd"
                            d="M2 12a10 10 0 1 1 20 0 10 10 0 0 1-20 0Zm9.4-5.5a1 1 0 1 0 0 2 1 1 0 1 0 0-2ZM10 10a1 1 0 1 0 0 2h1v3h-1a1 1 0 1 0 0 2h4a1 1 0 1 0 0-2h-1v-4c0-.6-.4-1-1-1h-2Z"
                            clip-rule="evenodd"
                        />
                    </svg>

                    <p>{{ t("tracking_infoPopOutChat") }}</p>
                </div>

                <GlobalButton @click="logicStore.isChatHidden = false">
                    {{ t("tracking_showChat") }}
                </GlobalButton>
            </div>

            <!--
                Kept out of the v-if chain above so the same instance survives opening/closing PiP:
                Teleport moves its DOM into the PiP window and back without remounting.
            -->
            <Teleport :to="pictureInPicture.container.value ?? 'body'" :disabled="!pictureInPicture.container.value">
                <div
                    v-if="emergencyStore.trackedEmergency && !errorLoadingMessages && !logicStore.isChatHidden"
                    :class="fillsWindow ? 'flex h-full flex-col' : ''"
                >
                    <!-- The game captures the cursor: tell players how to free it before they can click in here. -->
                    <i18n-t
                        v-if="pictureInPicture.container.value"
                        keypath="tracking_pipInputHint"
                        tag="p"
                        scope="global"
                        class="
                            mx-2 mb-2 rounded-lg bg-gray-100 p-2 text-xs
                            dark:bg-gray-900
                        "
                    >
                        <template #escape>
                            <kbd :class="keyBadgeClass" v-text="'Escape'" />
                        </template>
                        <template #mobiGlas>
                            <kbd :class="keyBadgeClass" v-text="'F1'" />
                        </template>
                        <template #interact>
                            <kbd :class="keyBadgeClass" v-text="'F'" />
                        </template>
                    </i18n-t>
                    <div class="mr-chat-feed-section" :class="fillsWindow ? 'flex min-h-0 flex-1 flex-col' : ''">
                        <ChatMessagesContainer
                            ref="chatMessagesRef"
                            :outgoing="outbox.messages.value"
                            :composer-error="errorSendingMessage"
                            :validation-error="isInvalidChatInput ? t('error_chatMessageTooLong') : ''"
                            :emergency-id="emergencyStore.trackedEmergency?.id"
                            :read-only="!canCompose"
                            :mutations-disabled="!!emergencyStore.trackedEmergency?.isComplete"
                            :messages="emergencyStore.trackedEmergencyMessages"
                            :emergency-members="emergencyStore.trackedEmergency.respondingTeam?.allMembers ?? []"
                            :user="userStore.user"
                            :client="{
                                id: emergencyStore.trackedEmergency.clientId,
                                rsiHandle: emergencyStore.trackedEmergency.clientRsiHandle,
                                discordId: emergencyStore.trackedEmergency.clientDiscordId,
                            }"
                            :is-popup-window="fillsWindow"
                            :is-delete-pending="(id) => deletingIds.has(id) || (sending && editingMessageId === id)"
                            @retry-message="retryMessage"
                            @dismiss-composer-error="errorSendingMessage = ''"
                            @typing="typingLabel = $event"
                            @reply-message="replyMessage"
                            @edit-message="(id, content) => handleEditMessage(id, content)"
                            @delete-message="(id) => handleDeleteMessage(id)"
                        />
                        <ChatTypingIndicator v-if="canCompose" :label="typingLabel" />
                    </div>

                    <div v-if="!canCompose" class="mr-chat-closed" role="status">
                        <InformationCircleSolidIcon class="size-5" aria-hidden="true" />
                        <div>
                            <p>{{ t("chat_closed") }}</p>
                            <p v-if="inputMessage" class="mt-2 whitespace-pre-wrap select-text">
                                <strong>{{ t("chat_sendFailed") }}</strong> {{ inputMessage }}
                            </p>
                        </div>
                    </div>
                    <div
                        v-else
                        class="mr-chat-composer" :class="{ 'mr-chat-composer-editing': editingMessageId, 'mr-chat-composer-invalid': isInvalidChatInput }"
                    >
                        <div v-if="editingMessageId" class="mr-chat-compose-context">
                            <span>{{ t("tracking_editingMessage") }}</span>
                            <button type="button" class="mr-chat-compose-action" :aria-label="t('tracking_backCancelButton')" @click="escapeEditingMessage()">
                                ×
                            </button>
                        </div>

                        <div v-if="replyingTo" class="mr-chat-compose-context">
                            <span>{{ t("chat_replying", { name: replyingTo.author }) }}</span>
                            <button type="button" class="mr-chat-compose-action" :aria-label="t('chat_cancelReply')" @click="replyingTo = undefined">
                                ×
                            </button>
                        </div>
                        <form class="mr-chat-compose-bar" @submit.prevent="sendMessage()">
                            <GlobalTextAreaInput
                                ref="messageInputRef"
                                v-model="inputMessage"
                                :disabled="sending || !canCompose"
                                :required="true"
                                class="min-w-0 flex-1"
                                :input-label="t('tracking_placeholderMessageInput')"
                                :placeholder="t('tracking_placeholderMessageInput')"
                                :rows="1"
                                :auto-grow="true"
                                :error="isInvalidChatInput"
                                max-height="max-h-40"
                                @update:model-value="(text) => chatMessagesRef?.activity(String(text ?? ''))"
                                @focusout="chatMessagesRef?.stop()"
                                @keydown.enter.exact.prevent="sendMessage()"
                                @keydown.esc="escapeEditingMessage()"
                                @keydown.up="editLastMessage"
                            />
                            <button
                                type="submit"
                                :disabled="isInvalidChatInput || sending || !inputMessage.trim() || !canCompose"
                                class="mr-chat-compose-action mr-chat-compose-send"
                                :aria-label="t('tracking_sendMessage')"
                            >
                                <PaperAirplaneSolidIcon class="size-5" aria-hidden="true" />
                            </button>
                        </form>
                    </div>
                </div>
            </Teleport>
        </GlobalCard>
    </div>
</template>

<style scoped>
#chatBox * {
    overflow-anchor: none;
}

#anchor {
    overflow-anchor: auto;
    height: 1px;
}
</style>
