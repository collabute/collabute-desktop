import { describe, expect, it } from "bun:test";
import type { ChatMessage } from "@renderer/features/chat/components/types";
import {
  finalizeChatMessages,
  hasSendableHomeChatContent,
  isEventForActiveChatSession,
} from "./chat-stream-lifecycle";

function assistant(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "assistant-1",
    role: "assistant",
    content: "Partial answer",
    timestamp: 1,
    isStreaming: true,
    ...overrides,
  };
}

describe("home chat stream lifecycle", () => {
  it("accepts paste-only messages as sendable context", () => {
    expect(
      hasSendableHomeChatContent({
        question: "",
        attachmentCount: 0,
        pastedTextCount: 1,
      })
    ).toBe(true);
    expect(
      hasSendableHomeChatContent({
        question: "   ",
        attachmentCount: 0,
        pastedTextCount: 0,
      })
    ).toBe(false);
  });

  it("strictly accepts events from only the active session", () => {
    expect(
      isEventForActiveChatSession(
        { type: "done", sessionId: "session-1" },
        "session-1"
      )
    ).toBe(true);
    expect(
      isEventForActiveChatSession(
        { type: "done", sessionId: "session-1" },
        "session-2"
      )
    ).toBe(false);
    expect(isEventForActiveChatSession({ type: "done" }, "session-1")).toBe(
      false
    );
    expect(
      isEventForActiveChatSession(
        { type: "done", sessionId: "session-1" },
        null
      )
    ).toBe(false);
  });

  it("keeps a partial interrupted answer but makes it terminal", () => {
    const result = finalizeChatMessages({
      messages: [assistant()],
      assistantId: "assistant-1",
      state: "interrupted",
    });

    expect(result[0]?.content).toBe("Partial answer");
    expect(result[0]?.isStreaming).toBe(false);
    expect(result[0]?.error).toBeUndefined();
  });

  it("removes an empty interrupted placeholder", () => {
    const result = finalizeChatMessages({
      messages: [assistant({ content: "" })],
      assistantId: "assistant-1",
      state: "interrupted",
    });

    expect(result).toEqual([]);
  });

  it("cleans unresolved tool artifacts on every terminal path", () => {
    const result = finalizeChatMessages({
      messages: [
        assistant({
          artifacts: [
            {
              id: "loading",
              type: "generic",
              status: "loading",
              toolName: "slowTool",
            },
            {
              id: "complete",
              type: "generic",
              status: "complete",
              toolName: "finishedTool",
            },
          ],
        }),
      ],
      assistantId: "assistant-1",
      state: "done",
    });

    expect(result[0]?.artifacts?.map((artifact) => artifact.id)).toEqual([
      "complete",
    ]);
  });

  it("surfaces an error and finalizes the active assistant", () => {
    const result = finalizeChatMessages({
      messages: [assistant()],
      assistantId: "assistant-1",
      state: "error",
      error: "Stream timed out",
    });

    expect(result[0]?.isStreaming).toBe(false);
    expect(result[0]?.error).toBe("Stream timed out");
  });
});
