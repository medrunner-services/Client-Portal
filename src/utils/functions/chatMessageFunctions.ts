import type { HttpModels } from "@medrunner/api-sdk";
import type { LocalChatMessage } from "@/@types/types.ts";
import { Class } from "@medrunner/api-sdk";

export interface OptimisticClientMessageInput extends Pick<HttpModels.ChatMessage, "emergencyId" | "senderId" | "senderRsiHandle" | "contents"> {
    timestamp: HttpModels.ChatMessage["created"];
}

/** Builds the complete temporary message shown while the client request is pending. */
export function createOptimisticClientMessage(input: OptimisticClientMessageInput): LocalChatMessage {
    return {
        id: "",
        created: input.timestamp,
        updated: input.timestamp,
        emergencyId: input.emergencyId,
        senderId: input.senderId,
        senderRsiHandle: input.senderRsiHandle,
        senderClass: Class.None,
        contents: input.contents,
        edited: false,
        deleted: false,
        local: true,
        error: false,
    };
}
