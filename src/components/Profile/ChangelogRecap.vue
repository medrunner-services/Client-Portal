<script setup lang="ts">
import type { ChangeKind, ChangeNote } from "@/utils/whatsNew";
import { computed, nextTick, onMounted, ref, shallowRef, useId, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";
import WhatsNewEvidence from "@/components/Profile/WhatsNewEvidence.vue";
import WhatsNewKindIcon from "@/components/Profile/WhatsNewKindIcon.vue";
import WhatsNewReleaseList from "@/components/Profile/WhatsNewReleaseList.vue";
import GlobalButton from "@/components/utils/GlobalButton.vue";
import GlobalCard from "@/components/utils/GlobalCard.vue";
import { dismissWhatsNew, hasDismissedWhatsNew, whatsNew } from "@/utils/whatsNew";

const { t } = useI18n();
const currentIndex = whatsNew.releases.findIndex(release => release.id === whatsNew.current);
const index = ref(currentIndex);
const release = computed(() => whatsNew.releases[index.value]!);
const selected = shallowRef<{ change: ChangeNote; kind: ChangeKind }>();
const dialog = useTemplateRef<HTMLDialogElement>("dialog");
const closeButton = useTemplateRef<HTMLButtonElement>("closeButton");
const backButton = useTemplateRef<HTMLButtonElement>("backButton");
const openButton = useTemplateRef<HTMLElement>("openButton");
const isOpen = ref(false);
const titleId = useId();
const introductionId = useId();
let backdropPressed = false;

function showDialog() {
    if (!dialog.value || dialog.value.open)
        return;
    isOpen.value = true;
    dialog.value.showModal();
}

function showFullRelease() {
    index.value = currentIndex;
    selected.value = undefined;
    showDialog();
}

function selectChange(change: ChangeNote, kind: ChangeKind) {
    selected.value = { change, kind };
    showDialog();
    if (dialog.value)
        dialog.value.scrollTop = 0;
    void nextTick(() => backButton.value?.focus());
}

function navigate(step: number) {
    index.value = Math.max(0, Math.min(whatsNew.releases.length - 1, index.value + step));
    if (dialog.value?.open)
        dialog.value.scrollTop = 0;
}

async function backToRelease() {
    const changeId = selected.value?.change.id;
    selected.value = undefined;
    await nextTick();
    const entry = changeId && dialog.value?.querySelector<HTMLButtonElement>(`[data-change="${CSS.escape(changeId)}"]`);
    if (entry)
        entry.focus();
    else
        closeButton.value?.focus();
}

function dismissDialog() {
    dismissWhatsNew(whatsNew.current);
    dialog.value?.close();
}

function clickedBackdrop(event: MouseEvent) {
    if (!dialog.value || event.target !== dialog.value)
        return false;
    const { left, right, top, bottom } = dialog.value.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

function handleBackdropClick(event: MouseEvent) {
    if (backdropPressed && clickedBackdrop(event))
        dismissDialog();
    backdropPressed = false;
}

function handleClose() {
    backdropPressed = false;
    isOpen.value = false;
    selected.value = undefined;
    if (document.activeElement === document.body)
        openButton.value?.querySelector("button")?.focus();
}

onMounted(() => {
    if (!hasDismissedWhatsNew(whatsNew.current))
        showFullRelease();
});
</script>

<template>
    <section>
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-Mohave text-2xl font-semibold uppercase">
                {{ t("user_whatsNew") }}
            </h2>
            <div ref="openButton">
                <GlobalButton type="secondary" @click="showFullRelease()">
                    {{ t("tracking_readMore") }}
                </GlobalButton>
            </div>
        </div>
        <GlobalCard class="mt-4">
            <WhatsNewReleaseList
                :release="release" :index="index" :count="whatsNew.releases.length"
                @navigate="navigate" @select="selectChange"
            />
        </GlobalCard>

        <dialog
            ref="dialog" :aria-labelledby="titleId" :aria-describedby="selected ? undefined : introductionId"
            class="whats-new-dialog" @cancel.prevent="dismissDialog()" @close="handleClose()"
            @pointerdown="backdropPressed = clickedBackdrop($event)" @click.self="handleBackdropClick"
        >
            <header class="dialog-header">
                <div class="flex min-w-0 items-center gap-2">
                    <WhatsNewKindIcon v-if="selected" :kind="selected.kind" />
                    <h2 :id="titleId" class="min-w-0 text-lg font-semibold wrap-break-word">
                        {{ selected?.change.title ?? t("user_whatsNew") }}
                    </h2>
                </div>
                <button
                    ref="closeButton" type="button" class="dialog-close" :aria-label="t('button_close')"
                    autofocus @click="dismissDialog()"
                >
                    <svg aria-hidden="true" class="size-4" viewBox="0 0 16 16" fill="none">
                        <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                    </svg>
                </button>
            </header>
            <div
                v-if="isOpen" class="
                    space-y-3 px-4 pb-5
                    sm:px-6
                "
            >
                <template v-if="selected">
                    <button ref="backButton" type="button" class="back-to-release" @click="backToRelease()">
                        <span aria-hidden="true">
                            ‹
                        </span> {{ t("tracking_backCancelButton") }}
                    </button>
                    <WhatsNewEvidence :key="selected.change.id" :change="selected.change" />
                </template>
                <template v-else>
                    <p :id="introductionId" class="dialog-introduction">
                        {{ release.introduction }}
                    </p>
                    <WhatsNewReleaseList
                        :release="release" :index="index" :count="whatsNew.releases.length" two-columns
                        @navigate="navigate" @select="selectChange"
                    />
                </template>
            </div>
            <footer v-if="isOpen" class="dialog-footer">
                <GlobalButton type="secondary" @click="dismissDialog()">
                    {{ t("chat_dismiss") }}
                </GlobalButton>
            </footer>
        </dialog>
    </section>
</template>

<style scoped>
@reference "@/assets/main.css";

.whats-new-dialog {
    @apply m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-6xl overflow-y-auto
        overscroll-contain rounded-lg border border-gray-200 bg-gray-50 text-gray-900 shadow-xl
        dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50;
}
.whats-new-dialog::backdrop {
    @apply bg-gray-900/60;
}
.dialog-header {
    @apply sticky top-0 z-10 flex min-h-14 items-center justify-between gap-3 bg-gray-50 px-4 py-2
        sm:px-6 dark:bg-gray-800;
}
.dialog-close {
    @apply grid size-9 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-gray-200 dark:hover:bg-gray-700;
}
.dialog-introduction {
    @apply max-w-prose text-sm text-gray-700 dark:text-gray-200;
}
.dialog-footer {
    @apply sticky bottom-0 flex justify-end border-t border-gray-200 bg-gray-50 px-4 py-2
        sm:px-6 dark:border-gray-700 dark:bg-gray-800;
}
.back-to-release {
    @apply cursor-pointer rounded-sm text-sm font-medium text-primary-600 underline-offset-3 hover:underline dark:text-primary-50;
}
</style>
