<script setup lang="ts">
import type { ChangeNote } from "@/utils/whatsNew";
import { computed, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";
import { whatsNewAsset } from "@/utils/whatsNew";

const props = defineProps<{ change: ChangeNote }>();
const { t } = useI18n();
const track = useTemplateRef<HTMLDivElement>("track");
const active = ref(0);
const aspectRatio = computed(() => Math.min(...props.change.images.map(image => image.width / image.height)));
const diagramScale = computed(() => Math.max(...props.change.diagrams.map(diagram => diagram.width)));
const paragraphParts = computed(() => props.change.summary.map(paragraph => paragraph.split(/\*\*/)));

function goTo(index: number) {
    const slide = track.value?.children[index] as HTMLElement | undefined;
    if (slide && track.value) {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        track.value.scrollTo({ left: slide.offsetLeft, behavior: reducedMotion ? "instant" : "smooth" });
    }
}

function syncActive() {
    const list = track.value;
    if (!list)
        return;
    const max = list.scrollWidth - list.clientWidth;
    const distance = (slide: Element) => Math.abs(Math.min((slide as HTMLElement).offsetLeft, max) - list.scrollLeft);
    const slides = [...list.children];
    active.value = slides.reduce((nearest, slide, index) =>
        distance(slide) < distance(slides[nearest]!) ? index : nearest, 0);
}
</script>

<template>
    <div class="space-y-4">
        <div class="max-w-prose space-y-1.5">
            <p v-for="(parts, paragraph) in paragraphParts" :key="paragraph">
                <template v-for="(part, index) in parts" :key="index">
                    <strong v-if="index % 2">{{ part }}</strong><template v-else>
                        {{ part }}
                    </template>
                </template>
            </p>
        </div>

        <div v-if="change.images.length" class="space-y-2">
            <div
                ref="track" class="gallery-track" tabindex="0" role="group" :aria-label="change.title"
                @scroll.passive="syncActive"
                @keydown.left.prevent="goTo(active - 1)"
                @keydown.right.prevent="goTo(active + 1)"
            >
                <figure
                    v-for="image in change.images" :key="image.asset" class="evidence-card gallery-slide"
                    :class="{ 'gallery-slide-single': change.images.length === 1 }"
                >
                    <figcaption class="evidence-label">
                        <span>{{ image.version }}</span>
                    </figcaption>
                    <div class="image-frame" :style="{ aspectRatio }">
                        <img :src="whatsNewAsset(image.asset)" :alt="image.alt" :width="image.width" :height="image.height">
                    </div>
                </figure>
            </div>
            <div v-if="change.images.length > 1" class="flex items-center justify-center gap-2" role="group" :aria-label="change.title">
                <button type="button" class="gallery-arrow" :aria-label="t('history_previous')" :disabled="active === 0" @click="goTo(active - 1)">
                    <span aria-hidden="true">
                        ‹
                    </span>
                </button>
                <button
                    v-for="(image, index) in change.images" :key="image.asset"
                    type="button" class="gallery-dot" :aria-label="image.version"
                    :aria-current="active === index || undefined" @click="goTo(index)"
                />
                <button type="button" class="gallery-arrow" :aria-label="t('history_next')" :disabled="active === change.images.length - 1" @click="goTo(active + 1)">
                    <span aria-hidden="true">
                        ›
                    </span>
                </button>
            </div>
        </div>

        <div
            v-if="change.diagrams.length" class="
                grid gap-3
                sm:grid-cols-2
            "
        >
            <figure v-for="diagram in change.diagrams" :key="diagram.asset" class="evidence-card">
                <figcaption class="evidence-label">
                    <span>{{ diagram.version }}</span>
                </figcaption>
                <div class="p-2">
                    <img
                        class="mx-auto h-auto" :src="whatsNewAsset(diagram.asset)" :alt="`${change.title} (${diagram.version})`"
                        :width="diagram.width" :height="diagram.height"
                        :style="{ width: `min(${diagram.width}px, ${100 * diagram.width / diagramScale}%)` }"
                    >
                </div>
            </figure>
        </div>
    </div>
</template>

<style scoped>
@reference "@/assets/main.css";

.gallery-track {
    @apply relative flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain rounded-lg;
    scrollbar-width: none;
}
.gallery-slide {
    @apply w-[86%] shrink-0 snap-start;
}
.gallery-slide:last-child {
    @apply snap-end;
}
.gallery-slide-single {
    @apply w-full;
}
.evidence-card {
    @apply min-w-0 overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700;
}
.evidence-label {
    @apply border-b border-gray-200 px-3 py-2 dark:border-gray-700 dark:bg-gray-800;

    span {
        @apply rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-primary-700
            dark:bg-blue-950 dark:text-blue-200;
    }
}
.image-frame {
    @apply relative max-h-[45dvh] min-h-24 w-full bg-slate-100 dark:bg-gray-900;

    img {
        @apply absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] object-scale-down object-center;
    }
}
.gallery-arrow {
    @apply size-9 rounded-full bg-gray-200 text-xl leading-none text-primary-700
        enabled:cursor-pointer enabled:hover:bg-gray-300 disabled:opacity-40
        dark:bg-gray-700 dark:text-white dark:enabled:hover:bg-gray-600;
}
.gallery-dot {
    @apply grid size-8 cursor-pointer place-items-center rounded-full;

    &::after {
        @apply size-2.5 rounded-full bg-gray-400 content-[''];
    }
    &[aria-current="true"]::after {
        @apply bg-primary-600 ring-2 ring-primary-600 ring-offset-2 dark:bg-blue-200 dark:ring-blue-200 dark:ring-offset-gray-800;
    }
}
</style>
