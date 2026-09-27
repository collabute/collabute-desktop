import { describe, expect, it } from "bun:test";
import {
  keepsLocalHistory,
  type NotesHistoryMessage,
} from "./notes-chat-history";

const saved: NotesHistoryMessage = {
  id: "saved-1-0",
  role: "user",
  content: "Earlier question",
};

function exchange(user: string, assistant: string): NotesHistoryMessage[] {
  return [
    saved,
    { id: "user-1", role: "user", content: user },
    { id: "assistant-1", role: "assistant", content: assistant },
  ];
}

describe("keepsLocalHistory", () => {
  it("keeps a finished exchange until the QA list includes it", () => {
    const local = exchange("What changed?", "The launch moved.");

    expect(keepsLocalHistory(local, [])).toBe(true);
    expect(
      keepsLocalHistory(local, [
        { role: "user", content: "Earlier question" },
        { role: "assistant", content: "Nothing yet." },
      ])
    ).toBe(true);
    expect(
      keepsLocalHistory(local, [
        { role: "user", content: "Earlier question" },
        { role: "assistant", content: "Nothing yet." },
        { role: "user", content: "What changed?" },
        { role: "assistant", content: "The launch moved." },
      ])
    ).toBe(false);
  });

  it("keeps an in-flight or failed reply", () => {
    expect(
      keepsLocalHistory(
        [
          { id: "user-1", role: "user", content: "Hello" },
          {
            id: "assistant-1",
            role: "assistant",
            content: "Hel",
            isStreaming: true,
          },
        ],
        []
      )
    ).toBe(true);
    expect(
      keepsLocalHistory(
        [
          { id: "user-1", role: "user", content: "Hello" },
          {
            id: "assistant-1",
            role: "assistant",
            content: "",
            error: "Stopped",
          },
        ],
        [{ role: "user", content: "Hello" }]
      )
    ).toBe(true);
  });

  it("does not treat one saved copy as two identical sends", () => {
    const local: NotesHistoryMessage[] = [
      { id: "user-1", role: "user", content: "Same" },
      { id: "assistant-1", role: "assistant", content: "Once" },
      { id: "user-2", role: "user", content: "Same" },
      { id: "assistant-2", role: "assistant", content: "Twice" },
    ];

    expect(
      keepsLocalHistory(local, [
        { role: "user", content: "Same" },
        { role: "assistant", content: "Once" },
      ])
    ).toBe(true);
    expect(
      keepsLocalHistory(local, [
        { role: "user", content: "Same" },
        { role: "assistant", content: "Once" },
        { role: "user", content: "Same" },
        { role: "assistant", content: "Twice" },
      ])
    ).toBe(false);
  });
});
