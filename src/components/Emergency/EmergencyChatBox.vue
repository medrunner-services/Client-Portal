<script setup lang="ts">
import type { ErrorPresentation } from "@/utils/errorDiagnostics";
import { ChatTypingIndicator, mentionsUser } from "@medrunner/portal-shared-components";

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
import { createOptimisticClientMessage } from "@/utils/functions/chatMessageFunctions.ts";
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
    errorSendingMessage.value = "";
    if (sending.value || !inputMessage.value || isInvalidChatInput.value)
        return;
    errorSendingMessage.value = "";

    sending.value = true;
    chatMessagesRef.value?.stop();
    const replyToMessageId = replyingTo.value?.id;
    replyingTo.value = undefined;
    const sendingConversation = emergencyStore.trackedEmergency?.id;
    const sendingAccount = userStore.user.id;
    const messageTime = new Date();
    let tempMessageIndex = -1;
    const pendingIndex = () => emergencyStore.trackedEmergencyMessages.findIndex(message => "local" in message && message.local && message.created?.getTime() === messageTime.getTime());

    try {
        if (emergencyStore.trackedEmergency) {
            if (editingMessageId.value) {
                if (originalEditedMessage.value === inputMessage.value) {
                    escapeEditingMessage();
                    return;
                }
                await emergencyStore.updateEmergencyMessage(editingMessageId.value, inputMessage.value);

                editingMessageId.value = undefined;
                inputMessage.value = "";
            }
            else {
                const messageContent = inputMessage.value;
                inputMessage.value = "";

                emergencyStore.trackedEmergencyMessages.push({ ...createOptimisticClientMessage({
                    emergencyId: emergencyStore.trackedEmergency.id,
                    senderId: userStore.user.id,
                    senderRsiHandle: userStore.user.rsiHandle,
                    contents: messageContent,
                    timestamp: messageTime,
                }), replyToMessageId });

                tempMessageIndex = pendingIndex();

                const newMessage = await emergencyStore.sendEmergencyMessage({
                    emergencyId: emergencyStore.trackedEmergency.id,
                    contents: messageContent,
                    replyToMessageId,
                });

                if (disposed || (emergencyStore.trackedEmergency?.id !== sendingConversation || userStore.user.id !== sendingAccount))
                    return;
                tempMessageIndex = pendingIndex();
                const networkMessageIndex = emergencyStore.trackedEmergencyMessages.findIndex(message => message.id === newMessage.id);

                if (networkMessageIndex !== -1)
                    emergencyStore.trackedEmergencyMessages.splice(tempMessageIndex, 1);
                else if (tempMessageIndex !== -1)
                    emergencyStore.trackedEmergencyMessages[tempMessageIndex] = newMessage;
            }
        }
        else {
            alertStore.newAlert(AlertColors.RED, errorPresentation({ kind: "frontend" }, t("error_failedMessage")));
        }
    }
    catch (error: any) {
        if (disposed || (emergencyStore.trackedEmergency?.id !== sendingConversation || userStore.user.id !== sendingAccount))
            return;
        errorSendingMessage.value = errorPresentation(error);

        tempMessageIndex = pendingIndex();
        if (tempMessageIndex !== -1) {
            const tempMessage = emergencyStore.trackedEmergencyMessages[tempMessageIndex];
            if ("error" in tempMessage)
                tempMessage.error = true;
        }
    }
    finally {
        sending.value = false;
        await nextTick(() => {
            messageInputRef.value?.focus();
        });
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

async function editLastMessage() {
    if (inputMessage.value)
        return;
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

async function replyMessage(id: string, author: string) {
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

        <GlobalCard
            class="" :class="props.isPopupWindow ? 'h-full' : `
                p-3!
                lg:p-6!
            `"
        >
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
                            mb-2 rounded-lg bg-gray-100 p-2 text-xs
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
                    <ChatMessagesContainer
                        ref="chatMessagesRef"
                        :emergency-id="emergencyStore.trackedEmergency?.id"
                        :read-only="!!emergencyStore.trackedEmergency?.isComplete"
                        :messages="emergencyStore.trackedEmergencyMessages"
                        :emergency-members="emergencyStore.trackedEmergency.respondingTeam?.allMembers ?? []"
                        :user="userStore.user"
                        :is-popup-window="fillsWindow"
                        :is-delete-pending="(id) => deletingIds.has(id) || (sending && editingMessageId === id)"
                        @typing="typingLabel = $event"
                        @reply-message="replyMessage"
                        @edit-message="(id, content) => handleEditMessage(id, content)"
                        @delete-message="(id) => handleDeleteMessage(id)"
                    />

                    <div
                        class="
                            mr-chat-composer mt-3 shrink-0 rounded-lg bg-gray-100 px-3 pt-3 pb-1.5
                            dark:bg-gray-900
                        " :class="{ 'border border-primary-600': editingMessageId }"
                    >
                        <div v-if="editingMessageId" class="-mt-1 mb-2 flex items-center gap-2 text-primary-600">
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke-width="1.5"
                                stroke="currentColor"
                                class="size-5 cursor-pointer"
                                @click="escapeEditingMessage()"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    d="m9.75 9.75 4.5 4.5m0-4.5-4.5 4.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                                />
                            </svg>

                            <p class="text-sm font-semibold">
                                {{ t("tracking_editingMessage") }}
                            </p>
                        </div>

                        <div v-if="replyingTo" class="mb-2 flex items-center justify-between text-sm">
                            <span>{{ t("chat_replying", { name: replyingTo.author }) }}</span>
                            <button type="button" :aria-label="t('chat_cancelReply')" @click="replyingTo = undefined">
                                ×
                            </button>
                        </div>
                        <form
                            class="
                                flex items-center gap-4
                                dark:bg-gray-900
                            " @submit.prevent="sendMessage()"
                        >
                            <GlobalTextAreaInput
                                ref="messageInputRef"
                                v-model="inputMessage"
                                :disabled="sending || !!emergencyStore.trackedEmergency?.isComplete"
                                :required="true"
                                class="w-full"
                                :placeholder="t('tracking_placeholderMessageInput')"
                                :rows="1"
                                :auto-grow="true"
                                :error="isInvalidChatInput"
                                max-height="max-h-40"
                                @update:model-value="(text) => chatMessagesRef?.activity(String(text ?? ''))"
                                @focusout="chatMessagesRef?.stop()"
                                @keydown.enter.exact.prevent="sendMessage()"
                                @keydown.esc="escapeEditingMessage()"
                                @keydown.prevent.up="editLastMessage()"
                            />
                            <button
                                type="submit"
                                :disabled="isInvalidChatInput || sending || !!emergencyStore.trackedEmergency?.isComplete"
                                class="
                                    mb-1 cursor-pointer justify-center text-primary-600
                                    disabled:cursor-not-allowed disabled:text-primary-600/50
                                "
                            >
                                <svg
                                    class="size-5 rotate-90"
                                    aria-hidden="true"
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="currentColor"
                                    viewBox="0 0 18 20"
                                >
                                    <path
                                        d="m17.914 18.594-8-18a1 1 0 0 0-1.828 0l-8 18a1 1 0 0 0 1.157 1.376L8 18.281V9a1 1 0 0 1 2 0v9.281l6.758 1.689a1 1 0 0 0 1.156-1.376Z"
                                    />
                                </svg>
                            </button>
                        </form>
                        <ChatTypingIndicator :label="typingLabel" />

                        <section v-if="errorSendingMessage" class="mr-chat-notice" role="status">
                            <GlobalErrorText class="w-full text-sm" :icon="false" :text="errorSendingMessage" />
                            <p class="mr-chat-notice-footer">
                                {{ t("chat_onlyYou") }}
                            </p>
                            <button type="button" @click="errorSendingMessage = ''">
                                {{ t("chat_dismiss") }}
                            </button>
                        </section>
                        <GlobalErrorText v-if="isInvalidChatInput" class="mt-3 w-full text-sm" :icon="false" :text="t('error_chatMessageTooLong')" />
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
