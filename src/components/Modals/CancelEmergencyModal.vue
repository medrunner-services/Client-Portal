<script setup lang="ts">
import type { ErrorPresentation } from "@/utils/errorDiagnostics";

import { CancellationReason } from "@medrunner/api-sdk";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import GlobalButton from "@/components/utils/GlobalButton.vue";
import GlobalErrorText from "@/components/utils/GlobalErrorText.vue";
import GlobalSelectInput from "@/components/utils/GlobalSelectInput.vue";
import ModalContainer from "@/components/utils/ModalContainer.vue";
import { useEmergencyStore } from "@/stores/emergencyStore";
import { getCancelReasonString } from "@/utils/functions/getStringsFunctions.ts";
import { errorPresentation } from "@/utils/functions/stringFunctions.ts";

const emit = defineEmits(["emergencyCanceled", "close"]);
const emergencyStore = useEmergencyStore();
const { t } = useI18n();

const inputCancelReason = ref<number | "">("");
const cancelingEmergency = ref(false);
const errorCancelingEmergency = ref<ErrorPresentation>("");

const selectOptions = [
    { value: "", label: t("tracking_selectAReason"), hidden: true },
    { value: CancellationReason.Rescued, label: getCancelReasonString(CancellationReason.Rescued) },
    {
        value: CancellationReason.SuccumbedToWounds,
        label: getCancelReasonString(CancellationReason.SuccumbedToWounds),
    },
    {
        value: CancellationReason.ServerError,
        label: getCancelReasonString(CancellationReason.ServerError),
    },
    {
        value: CancellationReason.Respawned,
        label: getCancelReasonString(CancellationReason.Respawned),
    },
    {
        value: CancellationReason.Other,
        label: getCancelReasonString(CancellationReason.Other),
    },
];

async function cancelEmergency() {
    errorCancelingEmergency.value = "";
    if (!inputCancelReason.value) {
        errorCancelingEmergency.value = t("tracking_selectAReason");
        return;
    }
    cancelingEmergency.value = true;
    errorCancelingEmergency.value = "";

    try {
        await emergencyStore.cancelEmergency(emergencyStore.trackedEmergency!.id, inputCancelReason.value);

        emit("emergencyCanceled");
    }
    catch (error: any) {
        errorCancelingEmergency.value = errorPresentation(error);
    }
    cancelingEmergency.value = false;
}
</script>

<template>
    <ModalContainer v-slot="modalContainer" :title="t('tracking_cancelEmergencyModalTitle')" @close="emit('close')">
        <div>
            <p
                class="
                    text-gray-500
                    dark:text-gray-400
                "
            >
                {{ t("tracking_cancelEmergencyModalSubTitle") }}
            </p>

            <form @submit.prevent="cancelEmergency()">
                <GlobalSelectInput
                    v-model="inputCancelReason"
                    class="mt-4"
                    :options="selectOptions"
                    :label="t('tracking_labelCancelEmergency')"
                    :required="true"
                />

                <div
                    class="
                        mt-8 gap-2
                        lg:flex
                    "
                >
                    <GlobalButton :loading="cancelingEmergency" :submit="true" size="full" icon="cancel">
                        {{
                            t("tracking_cancelButton")
                        }}
                    </GlobalButton>
                    <GlobalButton
                        type="secondary" size="full" class="
                            mt-2
                            lg:mt-0
                        " @click="modalContainer.close()"
                    >
                        {{ t("tracking_backCancelButton") }}
                    </GlobalButton>
                </div>
                <GlobalErrorText v-if="errorCancelingEmergency" :text="errorCancelingEmergency" :icon="false" class="mt-2 text-sm font-semibold" />
            </form>
        </div>
    </ModalContainer>
</template>

<style scoped></style>
