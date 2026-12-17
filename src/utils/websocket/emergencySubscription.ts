import type { DecodedHubContracts } from "@medrunner/api-sdk";

export type EmergencyEventHandler = DecodedHubContracts.IEmergencyReceiver["emergencyCreate"];
export type EmergencyEventRegistrar = (receiver: Partial<DecodedHubContracts.IEmergencyReceiver>) => () => void;
/** Own a pair of decoded notifications through the SDK session registration. */
export function subscribeToEmergencyEvents(register: EmergencyEventRegistrar, handlers: {
    onCreate: EmergencyEventHandler;
    onUpdate: EmergencyEventHandler;
}): () => void {
    return register({ emergencyCreate: handlers.onCreate, emergencyUpdate: handlers.onUpdate });
}
