<script setup lang="ts">
import type { ChangeKind } from "@/utils/whatsNew";

defineProps<{ kind: ChangeKind }>();

const marks = {
    feature: { path: "M8 3v10M3 8h10", color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
    change: { path: "M3 5h10m-3-3 3 3-3 3M13 11H3m3-3-3 3 3 3", color: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200" },
    fix: { path: "m3 8 3 3 7-7", color: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
    removal: { path: "M3 8h10", color: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
} satisfies Record<ChangeKind, { path: string; color: string }>;
</script>

<template>
    <span aria-hidden="true" class="inline-grid size-5 shrink-0 place-items-center rounded-sm" :class="marks[kind].color">
        <svg class="size-3.5" viewBox="0 0 16 16" fill="none">
            <path :d="marks[kind].path" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
    </span>
</template>
