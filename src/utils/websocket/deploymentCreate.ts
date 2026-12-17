import type { DecodedHubModels } from "@medrunner/api-sdk";
import { ClientType } from "@medrunner/api-sdk";

import { useLogicStore } from "@/stores/logicStore.ts";

export function deploymentCreate(newDeployment: DecodedHubModels.Deployment) {
    const logicStore = useLogicStore();

    if (newDeployment.clientType === ClientType.ClientPortal)
        logicStore.showNewUpdateBanner = true;
}
