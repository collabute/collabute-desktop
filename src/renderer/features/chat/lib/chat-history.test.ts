import { describe, expect, it } from "bun:test";
import { buildChatRequestHistory } from "./chat-history";
import type { ChatMessage } from "@renderer/features/chat/components/types";

const message = (overrides: Partial<ChatMessage>): ChatMessage => ({
  id: overrides.id ?? crypto.randomUUID(),
  role: overrides.role ?? "user",
  content: overrides.content ?? "",
  timestamp: overrides.timestamp ?? Date.now(),
  ...overrides,
});

describe("buildChatRequestHistory", () => {
  it("keeps the recent visible completed turns for chat continuity", () => {
    const history = buildChatRequestHistory([
      message({ role: "user", content: "Summarize this meeting" }),
      message({
        role: "assistant",
        content:
          "If you want, I can also turn this into:\n1. a 1-paragraph executive summary\n2. meeting notes with action items / follow-ups",
      }),
    ]);

    expect(history).toEqual([
      { role: "user", content: "Summarize this meeting" },
      {
        role: "assistant",
        content:
          "If you want, I can also turn this into:\n1. a 1-paragraph executive summary\n2. meeting notes with action items / follow-ups",
      },
    ]);
  });

  it("does not send streaming placeholders or errored messages", () => {
    const history = buildChatRequestHistory([
      message({ role: "user", content: "hello" }),
      message({ role: "assistant", content: "", isStreaming: true }),
      message({ role: "assistant", content: "failed", error: "Nope" }),
    ]);

    expect(history).toEqual([
      { role: "user", content: "hello" },
      { role: "assistant", content: '[The reply to "hello" did not finish.]' },
    ]);
  });

  it("marks a question whose reply was stopped before any text arrived", () => {
    const history = buildChatRequestHistory([
      message({ role: "user", content: "Write a long essay" }),
      message({ role: "user", content: "Make it about whiteboards" }),
      message({ role: "assistant", content: "Whiteboards…" }),
    ]);

    expect(history).toEqual([
      { role: "user", content: "Write a long essay" },
      {
        role: "assistant",
        content: '[The reply to "Write a long essay" did not finish.]',
      },
      { role: "user", content: "Make it about whiteboards" },
      { role: "assistant", content: "Whiteboards…" },
    ]);
  });

  it("keeps pasted display context out of model history", () => {
    const history = buildChatRequestHistory([
      message({
        role: "user",
        content: "Attach this to my memory",
        displayParts: [
          {
            type: "pasted_text",
            label: "Private meeting transcript",
            text: "This exact pasted body must not be replayed in history.",
          },
        ],
      }),
    ]);

    expect(history[0]).toEqual({
      role: "user",
      content: "Attach this to my memory",
    });
    expect(JSON.stringify(history)).not.toContain("exact pasted body");
  });

  it("keeps confirmation receipt metadata out of model history", () => {
    const history = buildChatRequestHistory([
      message({
        role: "assistant",
        content: "Saved to company brain: Planning transcript.",
        displayParts: [
          {
            type: "assistant_confirmation_receipt",
            pendingId: "pending-brain-1",
            state: "succeeded",
            retryable: false,
          },
        ],
        confirmationReceipt: {
          pendingId: "pending-brain-1",
          state: "succeeded",
          retryable: false,
        },
      }),
    ]);

    expect(history).toEqual([
      {
        role: "assistant",
        content: "Saved to company brain: Planning transcript.",
      },
    ]);
    expect(JSON.stringify(history)).not.toContain("pending-brain-1");
  });

  it("keeps truncated history within the chat schema limit", () => {
    const history = buildChatRequestHistory([
      message({
        role: "assistant",
        content: "A".repeat(5000),
      }),
    ]);

    expect(history).toHaveLength(1);
    expect(history[0]?.content).toHaveLength(4000);
    expect(history[0]?.content.endsWith("...")).toBe(true);
  });
});
