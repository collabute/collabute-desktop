import { describe, expect, it } from "bun:test";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import {
  buildLoadedHomeChatMessages,
  buildPersistableHomeChatMessages,
  buildPastedTextDisplayParts,
} from "./home-chat-persistence";

describe("home chat display-part persistence", () => {
  it("builds exact optimistic sent-state metadata from pasted text", () => {
    expect(
      buildPastedTextDisplayParts([
        {
          label: "Transcript",
          text: "  exact body\nwith spacing  ",
        },
      ])
    ).toEqual([
      {
        type: "pasted_text",
        label: "Transcript",
        text: "  exact body\nwith spacing  ",
      },
    ]);
    expect(buildPastedTextDisplayParts()).toBeUndefined();
  });

  it("syncs exact pasted display metadata separately from message content", () => {
    const pastedText =
      "  Speaker 1: leading space\n\nSpeaker 2: trailing space  ";
    const messages: ChatMessage[] = [
      {
        id: "user-1",
        role: "user",
        content: "  Attach this to my memory  ",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: pastedText,
          },
        ],
        timestamp: 1,
      },
      {
        id: "assistant-1",
        role: "assistant",
        content: "Saved",
        timestamp: 2,
        isStreaming: true,
      },
    ];

    expect(
      buildPersistableHomeChatMessages(
        messages,
        { "assistant-1": " to memory" },
        "assistant-1"
      )
    ).toEqual([
      {
        role: "user",
        content: "Attach this to my memory",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: pastedText,
          },
        ],
      },
      {
        role: "assistant",
        content: "Saved to memory",
      },
    ]);
  });

  it("reconstructs pasted display metadata when a home session is loaded", () => {
    const loaded = buildLoadedHomeChatMessages([
      {
        id: "server-message-1",
        role: "user",
        content: "Attach this to my memory",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: "Exact transcript body",
          },
        ],
        createdAt: "2026-07-29T09:00:00.000Z",
      },
    ]);

    expect(loaded).toEqual([
      {
        id: "user-server-message-1",
        role: "user",
        content: "Attach this to my memory",
        displayParts: [
          {
            type: "pasted_text",
            label: "Meeting transcript",
            text: "Exact transcript body",
          },
        ],
        timestamp: Date.parse("2026-07-29T09:00:00.000Z"),
      },
    ]);
  });

  it("never persists assistant display metadata", () => {
    const messages: ChatMessage[] = [
      {
        id: "assistant-1",
        role: "assistant",
        content: "Done",
        displayParts: [
          {
            type: "pasted_text",
            label: "Unexpected",
            text: "Must not be persisted",
          },
        ],
        timestamp: 1,
      },
    ];

    expect(buildPersistableHomeChatMessages(messages, {})).toEqual([
      { role: "assistant", content: "Done" },
    ]);
  });
});
