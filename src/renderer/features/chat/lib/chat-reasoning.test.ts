import { describe, expect, it } from "bun:test";
import {
  appendAssistantReasoning,
  formatThoughtDuration,
} from "./chat-reasoning";

describe("appendAssistantReasoning", () => {
  it("accumulates deltas on the assistant message and stamps timing", () => {
    const messages = [{ id: "user-1" }, { id: "assistant-1" }];

    const first = appendAssistantReasoning(messages, "assistant-1", "Need the ", 1_000);
    const second = appendAssistantReasoning(first, "assistant-1", "backlog.", 4_000);

    expect(second[0]).toEqual({ id: "user-1" });
    expect(second[1]).toEqual({
      id: "assistant-1",
      reasoning: "Need the backlog.",
      reasoningStartedAt: 1_000,
      reasoningUpdatedAt: 4_000,
    });
  });

  it("ignores empty deltas", () => {
    const messages = [{ id: "assistant-1" }];
    expect(appendAssistantReasoning(messages, "assistant-1", "", 1_000)).toBe(messages);
  });
});

describe("formatThoughtDuration", () => {
  it("formats short, second-level, and minute-level durations", () => {
    expect(formatThoughtDuration(300)).toBe("Thought for a moment");
    expect(formatThoughtDuration(12_400)).toBe("Thought for 12s");
    expect(formatThoughtDuration(120_000)).toBe("Thought for 2m");
    expect(formatThoughtDuration(95_000)).toBe("Thought for 1m 35s");
  });
});
