import { describe, expect, it } from "bun:test";
import { toChatHistoryItems } from "./use-home-chat-sessions";

describe("toChatHistoryItems", () => {
  it("merges home and meeting chats, newest created first", () => {
    const items = toChatHistoryItems({
      sessions: [
        {
          id: "conv_old",
          title: "Old chat, opened today",
          preview: "",
          createdAt: "2026-10-01T09:00:00.000Z",
          updatedAt: "2026-10-13T09:00:00.000Z",
        },
        {
          id: "conv_new",
          title: "New chat",
          preview: "",
          createdAt: "2026-10-12T09:00:00.000Z",
          updatedAt: "2026-10-12T09:05:00.000Z",
        },
      ],
      meetingChats: [
        {
          meetingId: "meeting_1",
          title: "Weekly sync",
          createdAt: "2026-10-05T09:00:00.000Z",
          updatedAt: "2026-10-05T09:10:00.000Z",
        },
      ],
    });

    expect(items.map((item) => item.id)).toEqual([
      "conv_new",
      "meeting:meeting_1",
      "conv_old",
    ]);
    expect(items[1]).toMatchObject({ kind: "meeting", meetingId: "meeting_1" });
  });

  it("falls back to updatedAt when the server has no createdAt", () => {
    const items = toChatHistoryItems({
      sessions: [
        { id: "conv_1", title: "Chat", preview: "", updatedAt: "2026-10-01T09:00:00.000Z" },
      ],
      meetingChats: [],
    });

    expect(items[0]).toMatchObject({
      kind: "home",
      createdAt: "2026-10-01T09:00:00.000Z",
    });
  });
});
