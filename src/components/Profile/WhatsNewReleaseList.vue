<script setup lang="ts">
import type { ChangeKind, ChangeNote, ReleaseSet } from "@/utils/whatsNew";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import WhatsNewKindIcon from "@/components/Profile/WhatsNewKindIcon.vue";

defineProps<{ release: ReleaseSet; index: number; count: number; twoColumns?: boolean }>();
const emit = defineEmits<{
    navigate: [step: number];
    select: [change: ChangeNote, kind: ChangeKind];
}>();
const { locale, t } = useI18n();
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeZone: "UTC" }));
const categoryKeys = {
    feature: "user_newFeaturesTitle",
    change: "user_improvementsTitle",
    fix: "user_bugFixesTitle",
} as const;
</script>

<template>
    <section>
        <div class="release-toolbar" :class="{ 'release-toolbar--paged': count > 1 }" role="group" :aria-label="t('user_whatsNew')">
            <button v-if="count > 1" type="button" class="release-nav release-previous" :disabled="index === count - 1" @click="emit('navigate', 1)">
                <span aria-hidden="true">
                    ‹
                </span> {{ t("history_previous") }}
            </button>
            <div class="release-range" aria-live="polite">
                <template v-for="(version, position) in [release.from, release.to]" :key="version">
                    <span
                        v-if="position" aria-hidden="true" class="
                            shrink-0 text-gray-500
                            dark:text-gray-400
                        "
                    >
                        →
                    </span>
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="version-badge">
                            {{ version }}
                        </span>
                        <time
                            :datetime="release.dates[version]" class="
                                text-gray-600
                                dark:text-gray-300
                            "
                        >
                            {{ dateFormat.format(new Date(release.dates[version]!)) }}
                        </time>
                    </div>
                </template>
            </div>
            <button v-if="count > 1" type="button" class="release-nav release-next" :disabled="index === 0" @click="emit('navigate', -1)">
                {{ t("history_next") }} <span aria-hidden="true">
                    ›
                </span>
            </button>
        </div>

        <div :class="{ 'release-groups--columns': twoColumns }">
            <section v-for="group in release.groups" :key="group.kind" class="release-group">
                <h3 class="text-base font-semibold">
                    {{ group.kind === "removal" ? group.heading : t(categoryKeys[group.kind]) }}
                </h3>
                <ul class="mt-1.5 space-y-0.5">
                    <li v-for="change in group.changes" :key="change.id">
                        <button
                            type="button" class="change-entry" :data-change="change.id" :title="change.title"
                            aria-haspopup="dialog" @click="emit('select', change, group.kind)"
                        >
                            <WhatsNewKindIcon :kind="group.kind" />
                            <span class="min-w-0 truncate">
                                {{ change.title }}
                            </span>
                        </button>
                    </li>
                </ul>
            </section>
        </div>
    </section>
</template>

<style scoped>
@reference "@/assets/main.css";

.release-toolbar {
    @apply mb-4 text-sm;
}
.release-toolbar--paged {
    @apply grid grid-cols-2 items-center gap-2 sm:grid-cols-[auto_1fr_auto];
}
.release-range {
    @apply flex flex-wrap items-center gap-x-3 gap-y-1;
}
.release-toolbar--paged .release-range {
    @apply col-span-2 row-start-1 sm:col-span-1 sm:col-start-2 sm:justify-center;
}
.release-previous {
    @apply justify-self-start sm:col-start-1 sm:row-start-1;
}
.release-next {
    @apply justify-self-end sm:col-start-3 sm:row-start-1;
}
.release-group {
    @apply mb-4 break-inside-avoid;
}
.release-groups--columns {
    @apply gap-8 md:columns-2;
}
.release-nav {
    @apply rounded-sm border border-gray-300 bg-white px-2.5 py-1 font-medium
        enabled:cursor-pointer enabled:hover:bg-gray-100 disabled:opacity-40
        dark:border-gray-600 dark:bg-gray-800 dark:enabled:hover:bg-gray-700;
}
.version-badge {
    @apply rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-primary-700
        dark:bg-blue-950 dark:text-blue-200;
}
.change-entry {
    @apply flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-sm py-1 text-left
        text-primary-600 underline-offset-3 hover:underline dark:text-primary-50;
}
</style>
