import { describe, expect, it } from "bun:test";
import { getLocalGeneralChatReply } from "./general-chat-shortcuts";

describe("getLocalGeneralChatReply", () => {
  it("returns a local reply for casual greetings", () => {
    expect(getLocalGeneralChatReply("hello")).toBeTruthy();
    expect(getLocalGeneralChatReply("sup")).toContain("ready to help");
    expect(getLocalGeneralChatReply("good morning")).toContain(
      "Good morning"
    );
  });

  it("skips non-greeting prompts", () => {
    expect(getLocalGeneralChatReply("what did I miss from Slack?")).toBeNull();
    expect(getLocalGeneralChatReply("create a task for this")).toBeNull();
  });

  it("returns a local reply for short acknowledgments", () => {
    expect(getLocalGeneralChatReply("thanks")).toBe(
      "Anytime. Let me know what you want to tackle next."
    );
    expect(getLocalGeneralChatReply("ok")).toBe("Sounds good.");
    expect(getLocalGeneralChatReply("bye")).toBe("Talk soon.");
  });
});
