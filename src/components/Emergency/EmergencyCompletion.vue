<script setup lang="ts">
import { MissionStatus, Rating } from "@medrunner/api-sdk";
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import GlobalButton from "@/components/utils/GlobalButton.vue";

import GlobalCard from "@/components/utils/GlobalCard.vue";
import GlobalSelectInput from "@/components/utils/GlobalSelectInput.vue";
import GlobalTextAreaInput from "@/components/utils/GlobalTextAreaInput.vue";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { getEmergencyStatusSubtitle, getEmergencyStatusTitle } from "@/utils/functions/getStringsFunctions.ts";
import { showRuntimeFailure } from "@/utils/functions/stringFunctions";

const emit = defineEmits(["ratedEmergency"]);
const emergencyStore = useEmergencyStore();
const { t } = useI18n();

const inputRating = ref<number | undefined>(undefined);
const inputRemarks = ref("");
const sendingRating = ref(false);

async function rateEmergency(): Promise<void> {
    try {
        sendingRating.value = true;
        if (inputRemarks.value && inputRating.value)
            await emergencyStore.rateCompletedEmergency(emergencyStore.trackedEmergency!.id, inputRating.value, inputRemarks.value);
        else if (inputRating.value)
            await emergencyStore.rateCompletedEmergency(emergencyStore.trackedEmergency!.id, inputRating.value);
        emit("ratedEmergency");
    }
    catch (_e) {
        showRuntimeFailure(_e);
        emit("ratedEmergency");
    }

    sendingRating.value = false;
}
</script>

<template>
    <div v-if="emergencyStore.trackedEmergency">
        <div class="min-h-11">
            <h2 class="font-Mohave text-2xl font-semibold uppercase">
                {{ t("home_OngoingEmergency") }}
            </h2>
        </div>

        <GlobalCard class="mt-8">
            <p class="font-Mohave text-3xl font-bold">
                {{ getEmergencyStatusTitle(emergencyStore.trackedEmergency.status) }}
            </p>
            <p class="mt-1 font-medium">
                {{ getEmergencyStatusSubtitle(emergencyStore.trackedEmergency.status) }}
            </p>

            <form
                v-if="(emergencyStore.trackedEmergency.status === MissionStatus.Success || emergencyStore.trackedEmergency.status === MissionStatus.Failed)"
                class="mt-10"
                @submit.prevent="rateEmergency"
            >
                <GlobalSelectInput
                    v-model="inputRating"
                    :options="[
                        { value: undefined, label: t('tracking_selectRating'), hidden: true },
                        { value: Rating.Good, label: t('tracking_good') },
                        { value: Rating.Bad, label: t('tracking_bad') },
                    ]"
                    :required="true"
                    :label="t('tracking_ratingTitle')"
                />

                <GlobalTextAreaInput v-model="inputRemarks" :label="t('tracking_remarks')" :helper="t('tracking_helperRemarks')" class="mt-4" />

                <GlobalButton
                    :submit="true" :loading="sendingRating" class="
                        mt-4
                        lg:w-fit
                    " size="full"
                >
                    {{ t("tracking_sendRating") }}
                </GlobalButton>
            </form>

            <div v-else class="mt-10">
                <GlobalButton
                    class="
                        mt-4
                        lg:w-fit
                    " size="full" @click="emit('ratedEmergency')"
                >
                    {{ t("tracking_finishButton") }}
                </GlobalButton>
            </div>
        </GlobalCard>
    </div>
</template>

<style scoped></style>
