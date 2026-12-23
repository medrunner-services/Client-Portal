import { Class, ConversationEventKind } from "@medrunner/api-sdk";
import { describe, expect, it } from "vitest";
import { isClientConversationEvent, messageRow, normalizedMessage } from "@/composables/usePortalConversation";

describe("conversation presentation adapter", () => {
    it("uses the persisted account handle and emergency client identity without resolving Discord profile identity", () => {
        expect(messageRow({ id: "source", created: new Date(1000), senderId: "staff", senderRsiHandle: "Departed_RSI", senderClass: Class.Lead, contents: "Instruction", pinnedAt: new Date(2000) }, "client")).toMatchObject({
            id: "source",
            senderId: "staff",
            author: "Departed_RSI",
            staff: true,
            pinned: true,
        });
        expect(messageRow({ senderId: "client", senderClass: Class.None, senderRsiHandle: "Client_RSI" }, "client")).toMatchObject({ author: "Client_RSI", staff: false });
    });
    it.each([false, true])("styles the emergency client independently of class (pending: %s)", (local) => {
        expect(messageRow({ senderId: "client", senderClass: Class.Lead, local }, "client")).toMatchObject({ staff: false, local });
        expect(messageRow({ senderId: "other", senderClass: Class.None, local }, "client")).toMatchObject({ staff: true, local });
    });
    it("does not treat missing client and sender IDs as a client match", () => {
        expect(messageRow({}, undefined).staff).toBe(true);
        expect(messageRow({ senderId: "other" }, null).staff).toBe(true);
    });
    it("passes current or redacted source previews without inserting mentions or former text", () => {
        expect(messageRow({ contents: "Reply", replyToMessageId: "source", replyPreview: { id: "source", deleted: true, senderRsiHandle: null, contents: null } }, "client")).toMatchObject({
            contents: "Reply",
            reply: { id: "source", deleted: true, contents: null, author: null },
        });
        expect(messageRow({ local: true, contents: "Pending", created: new Date(1000) }, "client")).toMatchObject({ id: "local:1000", local: true });
    });
    it("requires response identity and decoded timestamps before context/pin state is accepted", () => {
        expect(() => normalizedMessage({})).toThrow();
        expect(normalizedMessage({ id: "id", emergencyId: "mission", created: new Date(1000) }).contents).toBe("");
    });
});

it("limits client events to lead and mission milestones", () => {
    const allowed = [ConversationEventKind.LeadAccepted, ConversationEventKind.LeadWithdrew, ConversationEventKind.TeamEmbarked, ConversationEventKind.MissionCompleted];
    for (const kind of Object.values(ConversationEventKind))
        expect(isClientConversationEvent(kind)).toBe(allowed.includes(kind));
    expect(isClientConversationEvent(undefined)).toBe(false);
    expect(isClientConversationEvent(-1)).toBe(false);
});

it("preserves local delivery failure state for the chat feed", () => {
    expect(messageRow({ id: "local:one", local: true, error: true, sendError: "Offline", contents: "Keep me" }, "client")).toMatchObject({
        id: "local:one",
        local: true,
        error: true,
        sendError: "Offline",
        contents: "Keep me",
    });
});
