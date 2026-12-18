<script setup lang="ts">
import type { HttpModels } from "@medrunner/api-sdk";

import type { TrackedChatMessageItem } from "@/@types/types.ts";

import type { ErrorPresentation } from "@/utils/errorDiagnostics";
import { Class } from "@medrunner/api-sdk";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import ChatMessageToolbar from "@/components/Emergency/ChatMessageToolbar.vue";
import GlobalErrorText from "@/components/utils/GlobalErrorText.vue";
import GlobalLocalizedDate from "@/components/utils/GlobalLocalizedDate.vue";
import { useLogicStore } from "@/stores/logicStore.ts";
import { timestampMillis, timestampToFullDateTimeZone } from "@/utils/functions/dateTimeFunctions.ts";
import { parseMarkdown, replaceAtMentions } from "@/utils/functions/stringFunctions.ts";

export interface Props {
    messages: TrackedChatMessageItem[];
    emergencyMembers: HttpModels.Responder[];
    errorLoadingAdditionalMessages?: ErrorPresentation;
    keepScrollPosition?: boolean;
    user: HttpModels.Person;
    isPopupWindow?: boolean;
    editingMessageId?: string;
    isTranscript?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
    keepScrollPosition: false,
    isPopupWindow: false,
    isTranscript: false,
});
const emit = defineEmits<{
    loadNewMessages: [];
    editMessage: [id: string, contents: string];
    deleteMessage: [id: string];
}>();

const { t } = useI18n();
const logicStore = useLogicStore();

const chatBox = ref<HTMLDivElement | null>(null);
const distanceFromBottom = ref(0);
const showFullMessage = ref<Record<string, boolean>>({});
const readMoreClicked = ref(false);
const hoveredMessageId = ref<string | undefined>();

onMounted(() => {
    if (chatBox.value) {
        chatBox.value.scrollTop = chatBox.value.scrollHeight;

        const observer = new MutationObserver((event) => {
            const hasToolbarMutation = event.some((mutation) => {
                const addedHasToolbar = Array.from(mutation.addedNodes).some(node => node instanceof Element && node.id === "chatMessageToolbar");
                const removedHasToolbar = Array.from(mutation.removedNodes).some(
                    node => node instanceof Element && node.id === "chatMessageToolbar",
                );
                return addedHasToolbar || removedHasToolbar;
            });

            if (chatBox.value && !hasToolbarMutation) {
                if (!readMoreClicked.value) {
                    if (props.keepScrollPosition) {
                        chatBox.value.scrollTop = chatBox.value.scrollHeight - distanceFromBottom.value;
                    }
                    else {
                        chatBox.value.scrollTop = chatBox.value.scrollHeight;
                    }
                }
                else {
                    readMoreClicked.value = false;
                }
            }
        });

        observer.observe(chatBox.value, { childList: true, subtree: true });

        chatBox.value.addEventListener("scroll", () => {
            if (chatBox.value?.scrollTop === 0) {
                distanceFromBottom.value = chatBox.value.scrollHeight - chatBox.value.scrollTop;
                emit("loadNewMessages");
            }
        });
    }
});

const sortedMessages = computed<(TrackedChatMessageItem & { id: string; contents: string })[]>(() => {
    return [...props.messages].filter((obj): obj is TrackedChatMessageItem & { id: string; contents: string } => typeof obj.id === "string" && typeof obj.contents === "string").sort((a, b) => timestampMillis(a.created) - timestampMillis(b.created));
});

function parseChatMessageString(message: TrackedChatMessageItem): string {
    const htmlMessage = parseMarkdown(message.contents);

    return replaceAtMentions(htmlMessage, message.senderId, true, props.emergencyMembers, props.user);
}

function getMessageAuthor(message: TrackedChatMessageItem): string {
    let author;
    const teamMember = props.emergencyMembers.find(staff => staff.id === message.senderId);

    if (message.senderId === props.user.id) {
        author = props.user.rsiHandle ?? t("tracking_chatDefaultStaffName");
    }
    else if (teamMember) {
        author = teamMember.rsiHandle;
    }
    else {
        author = t("tracking_chatDefaultStaffName");
    }

    return `${author}`;
}

function isMessageAuthor(id: string | null | undefined): boolean {
    return id === props.user.id;
}

function isOfficialMessage(message: TrackedChatMessageItem): boolean {
    return message.senderId !== props.user.id
        || message.senderClass !== Class.None;
}

/**
 * Whether the bubble is drawn with a fill in both themes (`bg-primary-600` for responders, a gray fill for the
 * client), so its text must stay light whatever the active theme. HttpModels.Responder bubbles keep their fill even once
 * deleted; only the client's own deleted messages are unfilled and follow the light/dark text colours.
 */
function hasFilledBubble(message: TrackedChatMessageItem): boolean {
    return isOfficialMessage(message) || !message.deleted;
}

function authorNameClasses(message: TrackedChatMessageItem): string {
    return hasFilledBubble(message) ? "text-gray-50" : "text-gray-900 dark:text-gray-50";
}

function messageBodyClasses(message: TrackedChatMessageItem): string[] {
    if (!hasFilledBubble(message))
        return ["text-gray-900 italic dark:prose-invert dark:text-white"];

    const classes = ["prose-invert text-white"];
    // `markdown-extras` forces white on every markdown element, so it is only safe on a filled bubble.
    if (isMessageAuthor(message.senderId))
        classes.push("markdown-extras");
    if (message.deleted)
        classes.push("italic");

    return classes;
}

function isMessageChain(index: number): "top" | "middle" | "bottom" | false {
    if (sortedMessages.value.length <= 1) {
        return false;
    }
    else {
        const prevMessage = sortedMessages.value[index - 1];
        const nextMessage = sortedMessages.value[index + 1];
        const currentMessage = sortedMessages.value[index];

        if (index === 0) {
            if (nextMessage && currentMessage.senderId === nextMessage.senderId)
                return "top";
            else return false;
        }
        else {
            if (prevMessage && nextMessage && currentMessage.senderId !== prevMessage.senderId && currentMessage.senderId === nextMessage.senderId)
                return "top";

            if (prevMessage && nextMessage && currentMessage.senderId === prevMessage.senderId && currentMessage.senderId === nextMessage.senderId)
                return "middle";

            if (prevMessage && currentMessage.senderId === prevMessage.senderId && (!nextMessage || currentMessage.senderId !== nextMessage.senderId))
                return "bottom";
            else return false;
        }
    }
}

function truncatedMessage(message: TrackedChatMessageItem): string {
    const parsedMessage = parseChatMessageString(message);
    return (message.contents?.length ?? 0) > 500 ? `${parsedMessage.substring(0, 500)}...` : parsedMessage;
}

function messageClasses(message: TrackedChatMessageItem, messageIndex: number): string {
    const classes: string[] = [];

    if (!isOfficialMessage(message)) {
        classes.push("self-end lg:mr-6");
        if ("local" in message && message.local) {
            if (message.error)
                classes.push("bg-red-900/50 text-white");
            else
                classes.push("bg-gray-600/25 text-white");
        }

        else if (message.deleted) {
            classes.push("border border-gray-200 text-gray-900 dark:text-white dark:border-gray-700");
        }
        else {
            classes.push("bg-gray-600 text-white");
        }

        if (messageIndex === 0)
            classes.push("mt-6");
        if (isMessageChain(messageIndex) === "top") {
            if (messageIndex !== 0)
                classes.push("mt-4");

            classes.push("pt-1 rounded-br");
        }
        else if (isMessageChain(messageIndex) === "middle") {
            classes.push("mt-0 pt-1 rounded-r");
        }
        else if (isMessageChain(messageIndex) === "bottom") {
            classes.push("mt-0 pt-1 rounded-tr");
        }
        else {
            classes.push("mt-4 pt-2");
        }

        if (message.deleted && !logicStore.darkMode)
            classes.push("mt-0.5 mb-0.5");
    }
    else {
        classes.push("self-start bg-primary-600 text-white");
        if (isMessageChain(messageIndex) === "top") {
            if (messageIndex === 0)
                classes.push("mt-0");
            else classes.push("mt-4");

            classes.push("pt-2 rounded-bl");
        }
        else if (isMessageChain(messageIndex) === "middle") {
            classes.push("mt-1 pt-1 rounded-l");
        }
        else if (isMessageChain(messageIndex) === "bottom") {
            classes.push("mt-1 pt-1 rounded-tl");
        }
        else {
            classes.push("mt-4 pt-2");
        }
    }

    return classes.join(" ");
}
</script>

<template>
    <div id="chatBox" ref="chatBox" :class="props.isPopupWindow ? 'h-full' : 'h-[45vh]'" class="flex flex-col overflow-y-scroll">
        <GlobalErrorText v-if="props.errorLoadingAdditionalMessages" class="flex justify-center py-4" :text="props.errorLoadingAdditionalMessages" />
        <div v-if="messages.length === 0" class="relative top-1/2">
            <p class="text-center">
                {{ t("history_chatTranscriptEmpty") }}
            </p>
        </div>
        <div
            v-for="(message, index) in sortedMessages"
            v-else
            :key="message.id ?? undefined"
            class="
                relative flex max-w-[80%] flex-col rounded-lg border border-gray-200 px-2 pb-1
                lg:px-4
                dark:border-gray-700
            "
            :class="messageClasses(message, index)"
            @mouseenter="'local' in message ? null : hoveredMessageId = message.id"
            @mouseleave="'local' in message ? null : hoveredMessageId = undefined"
        >
            <p
                v-if="!isMessageAuthor(message.senderId) && (!isMessageChain(index) || isMessageChain(index) === 'top')"
                class="text-sm font-bold"
                :class="authorNameClasses(message)"
            >
                {{ getMessageAuthor(message) }}
            </p>
            <p
                class="prose mt-1 wrap-break-word"
                :class="messageBodyClasses(message)"
                v-html="
                    message.deleted
                        ? t('tracking_chatMessageDeleted')
                        : showFullMessage[message.id]
                            ? parseChatMessageString(message)
                            : truncatedMessage(message)
                "
            />
            <div class="flex items-center justify-between">
                <p
                    v-if="(message.contents?.length ?? 0) > 500 && !showFullMessage[message.id]"
                    class="mt-1 cursor-pointer text-sm font-semibold underline"
                    @click="
                        showFullMessage[message.id] = !showFullMessage[message.id];
                        readMoreClicked = true;
                    "
                >
                    {{ t("tracking_readMore") }}
                </p>
                <div class="mt-1 ml-auto flex items-center gap-2 text-xs">
                    <p v-if="message.edited" :title="timestampToFullDateTimeZone(message.updated)" class="italic">
                        ({{ t("tracking_edited") }})
                    </p>

                    <GlobalLocalizedDate :date="message.created" format="toHours" />

                    <div v-if="'error' in message && message.error" :title="t('error_sendingMessage')">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-5 text-white">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
                        </svg>
                    </div>
                </div>
            </div>

            <ChatMessageToolbar
                v-if="!isTranscript && isMessageAuthor(message.senderId) && hoveredMessageId === message.id && !message.deleted"
                @edit-click="emit('editMessage', message.id, message.contents)"
                @delete-click="emit('deleteMessage', message.id)"
            />
        </div>

        <div id="anchor" />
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

.markdown-extras * {
    border-inline-start-color: #e2e8f0;
    color: white !important;
}

.markdown-extras * ::marker {
    color: white !important;
}
</style>
