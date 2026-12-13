<script setup lang="ts">
import { useI18n } from "vue-i18n";

import GlobalCard from "@/components/utils/GlobalCard.vue";

const { t } = useI18n();

const appVersion = __APP_VERSION__;
</script>

<template>
    <div>
        <div class="flex min-h-11 items-center justify-between">
            <h2 class="font-Mohave text-2xl font-semibold uppercase">
                {{ t("user_whatsNew") }}
            </h2>
            <p class="rounded-full bg-primary-100 px-2 py-1 text-xs font-semibold text-primary-600">
                v{{ appVersion }}
            </p>
        </div>

        <GlobalCard class="mt-4 flex flex-col">
            <div>
                <div class="w-full">
                    <p class="text-xl font-semibold">
                        {{ t("user_newFeaturesTitle") }}
                    </p>
                    <ul class="mt-2 flex list-inside list-disc flex-col gap-1">
                        <li>Added step-by-step emergency details and pop-out chat.</li>
                        <li>Added new location types and language options.</li>
                    </ul>
                </div>

                <div class="mt-8 w-full">
                    <p class="text-xl font-semibold">
                        {{ t("user_improvementsTitle") }}
                    </p>
                    <ul class="mt-2 flex list-inside list-disc flex-col gap-1">
                        <li>Improved history filters, charts and mobile layouts.</li>
                        <li>Added copyable error IDs to make reporting problems easier.</li>
                    </ul>
                </div>

                <div class="mt-8 w-full">
                    <p class="text-xl font-semibold">
                        {{ t("user_bugFixesTitle") }}
                    </p>
                    <ul class="mt-2 flex list-inside list-disc flex-col gap-1">
                        <li>Fixed emergency availability, location validation and sign-in issues.</li>
                        <li>Fixed chat formatting, including detail messages forwarded to Discord.</li>
                    </ul>
                </div>
            </div>
        </GlobalCard>
    </div>
</template>

<style scoped></style>
