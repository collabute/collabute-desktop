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

    expect(history).toEqual([{ role: "user", content: "hello" }]);
  });
});
