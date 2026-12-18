import { Class } from "@medrunner/api-sdk";
import { describe, expect, it } from "vitest";
import { messageRow, normalizedMessage } from "@/composables/usePortalConversation";

describe("conversation presentation adapter", () => {
    it("uses the persisted account handle and staff class without resolving Discord profile identity", () => {
        expect(messageRow({ id: "source", created: new Date(1000), senderId: "staff", senderRsiHandle: "Departed_RSI", senderClass: Class.Lead, contents: "Instruction", pinnedAt: new Date(2000) })).toMatchObject({
            id: "source",
            senderId: "staff",
            author: "Departed_RSI",
            staff: true,
            pinned: true,
        });
        expect(messageRow({ senderId: "client", senderClass: Class.None, senderRsiHandle: "Client_RSI" })).toMatchObject({ author: "Client_RSI", staff: false });
    });
    it("passes current or redacted source previews without inserting mentions or former text", () => {
        expect(messageRow({ contents: "Reply", replyToMessageId: "source", replyPreview: { id: "source", deleted: true, senderRsiHandle: null, contents: null } })).toMatchObject({
            contents: "Reply",
            reply: { id: "source", deleted: true, contents: null, author: null },
        });
        expect(messageRow({ local: true, contents: "Pending", created: new Date(1000) })).toMatchObject({ id: "local:1000", local: true });
    });
    it("requires response identity and decoded timestamps before context/pin state is accepted", () => {
        expect(() => normalizedMessage({})).toThrow();
        expect(normalizedMessage({ id: "id", emergencyId: "mission", created: new Date(1000) }).contents).toBe("");
    });
});
