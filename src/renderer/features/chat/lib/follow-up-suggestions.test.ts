import { describe, expect, it } from "bun:test";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import {
  applyFollowUpSuggestions,
  selectVisibleFollowUpSuggestions,
} from "./follow-up-suggestions";

function message(
  id: string,
  role: ChatMessage["role"],
  extras: Partial<ChatMessage> = {}
): ChatMessage {
  return {
    id,
    role,
    content: extras.content ?? "",
    timestamp: 1,
    ...extras,
  };
}

describe("applyFollowUpSuggestions", () => {
  it("stores suggestions on the active assistant message", () => {
    const next = applyFollowUpSuggestions(
      [
        message("user-1", "user"),
        message("assistant-1", "assistant", { content: "Here is the recap." }),
      ],
      "assistant-1",
      ["Summarize Slack", "Open the latest meeting"]
    );

    expect(next[1]?.followUpSuggestions).toEqual([
      "Summarize Slack",
      "Open the latest meeting",
    ]);
  });

  it("ignores an empty payload", () => {
    const messages = [message("assistant-1", "assistant")];
    expect(applyFollowUpSuggestions(messages, "assistant-1", [])).toBe(messages);
  });
});

describe("selectVisibleFollowUpSuggestions", () => {
  const withChips = [
    message("user-1", "user"),
    message("assistant-1", "assistant", {
      content: "Done",
      followUpSuggestions: ["Draft a ticket", "Check Vercel"],
    }),
  ];

  it("returns chips from the last completed assistant turn", () => {
    expect(
      selectVisibleFollowUpSuggestions({
        messages: withChips,
        isLoading: false,
        hasPendingAction: false,
      })
    ).toEqual(["Draft a ticket", "Check Vercel"]);
  });

  it("hides chips while streaming or when HITL owns the tray", () => {
    expect(
      selectVisibleFollowUpSuggestions({
        messages: withChips,
        isLoading: true,
        hasPendingAction: false,
      })
    ).toEqual([]);
    expect(
      selectVisibleFollowUpSuggestions({
        messages: withChips,
        isLoading: false,
        hasPendingAction: true,
      })
    ).toEqual([]);
  });

  it("hides chips while an integration connect prompt is visible", () => {
    expect(
      selectVisibleFollowUpSuggestions({
        messages: [
          ...withChips,
          message("assistant-2", "assistant", {
            artifacts: [
              {
                id: "connect-1",
                type: "connect_prompt",
                status: "complete",
                toolName: "getUpcomingCalendarEvents",
                data: {
                  type: "connect_prompt",
                  notConnected: true,
                  integrationType: "google_calendar",
                  integrationName: "Google Calendar",
                  message: "Connect a calendar",
                },
              },
            ],
          }),
        ],
        isLoading: false,
        hasPendingAction: false,
      })
    ).toEqual([]);
  });
});
