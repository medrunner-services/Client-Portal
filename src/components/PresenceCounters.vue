<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { useI18n } from "vue-i18n";
import { usePortalPresence } from "@/utils/portalPresence";

const { state, scope } = usePortalPresence();
const { t } = useI18n();
const open = ref(false);
const tooltipId = useId();
const portal = computed(() => state.value.snapshots.find(snapshot => snapshot.scope.page === "$portal"));
const rows = computed(() => state.value.snapshots.map(snapshot => ({
    key: snapshot.scope.page,
    label: snapshot.scope.page === "$portal" ? "presence_onlineCount" : "presence_pageCount",
    counts: snapshot.counts,
})).sort((a, b) => Number(a.key === "$portal") - Number(b.key === "$portal")));
</script>

<template>
    <div
        v-if="scope" class="relative ml-5 inline-flex" data-testid="presence-counter"
        @mouseenter="open = true" @mouseleave="open = false" @focusin="open = true" @focusout="open = false"
        @keydown.esc="open = false"
    >
        <button
            type="button" class="
                inline-flex items-center gap-1.5 rounded-sm p-1 text-sm text-gray-600
                hover:text-gray-900
                focus-visible:outline-2 focus-visible:outline-offset-4
                dark:text-gray-300
                dark:hover:text-white
            "
            :aria-label="`${t('presence_portal')}: ${state.available ? portal?.counts.total ?? '—' : t('presence_unavailable')}`"
            :aria-describedby="open ? tooltipId : undefined"
            @click="open = true"
        >
            <span class="relative inline-flex">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                    <circle cx="9" cy="8" r="3" />
                    <path stroke-linecap="round" d="M3 19v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v1" />
                </svg>
                <span
                    v-if="state.available" class="
                        absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-green-500
                        motion-safe:animate-pulse
                    "
                    data-testid="presence-live" aria-hidden="true"
                />
            </span>
            <span class="min-w-3 text-center tabular-nums" data-testid="presence-total">{{ state.available ? portal?.counts.total ?? '—' : '—' }}</span>
        </button>
        <div
            v-if="open" :id="tooltipId" role="tooltip" class="
                absolute top-full right-0 z-50 mt-2 w-72 rounded-lg border border-gray-200 bg-white p-3 text-xs font-normal text-gray-700 shadow-lg
                dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200
            "
        >
            <div class="mb-2 flex items-center justify-between">
                <span class="font-semibold">{{ t('presence_settings') }}</span>
                <span
                    v-if="state.available" class="
                        inline-flex items-center gap-1 text-green-600
                        dark:text-green-400
                    "
                >
                    <span
                        class="
                            size-1.5 rounded-full bg-green-500
                            motion-safe:animate-pulse
                        " aria-hidden="true"
                    />
                    {{ t('presence_live') }}
                </span>
            </div>
            <p v-if="!state.available">
                {{ t('presence_unavailable') }}
            </p>
            <table v-else class="w-full text-right tabular-nums">
                <thead>
                    <tr class="text-[10px] font-medium">
                        <th class="pb-1 text-left">
                            <span class="sr-only">{{ t('presence_total') }}</span>
                        </th>
                        <th
                            class="
                                pb-1 text-green-600
                                dark:text-green-400
                            "
                        >
                            {{ t('presence_active') }}
                        </th>
                        <th
                            class="
                                pb-1 text-yellow-600
                                dark:text-yellow-300
                            "
                        >
                            {{ t('presence_idle') }}
                        </th>
                        <th
                            class="
                                pb-1 text-orange-600
                                dark:text-orange-400
                            "
                        >
                            {{ t('presence_away') }}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in rows" :key="row.key" :data-presence-scope="row.key === '$portal' ? 'portal' : 'page'">
                        <th scope="row" class="py-1 text-left font-normal">
                            <i18n-t :keypath="row.label" tag="span" scope="global" class="whitespace-nowrap">
                                <template #count>
                                    <span class="font-semibold" data-presence-count="total">{{ row.counts.total }}</span>
                                </template>
                            </i18n-t>
                        </th>
                        <td
                            class="
                                py-1 text-green-600
                                dark:text-green-400
                            " data-presence-count="active"
                        >
                            {{ row.counts.active }}
                        </td>
                        <td
                            class="
                                py-1 text-yellow-600
                                dark:text-yellow-300
                            " data-presence-count="idle"
                        >
                            {{ row.counts.idle }}
                        </td>
                        <td
                            class="
                                py-1 text-orange-600
                                dark:text-orange-400
                            " data-presence-count="away"
                        >
                            {{ row.counts.away }}
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
</template>
