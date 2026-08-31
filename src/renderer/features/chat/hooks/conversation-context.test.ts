import { describe, expect, it } from "bun:test";
import {
  clearConversationContext,
  getConversationContextKey,
  getConversationIdForContext,
  resetConversationContext,
  updateConversationIdFromEvent,
} from "./conversation-context";

describe("conversation context helpers", () => {
  it("builds context keys for home, meetings, and schedules", () => {
    expect(getConversationContextKey(null)).toBe("home");
    expect(getConversationContextKey("m_123")).toBe("meeting:m_123");
    expect(getConversationContextKey(null, "sch_1")).toBe("schedule:sch_1");
    expect(getConversationContextKey("m_123", "sch_1")).toBe("meeting:m_123");
  });

  it("updates conversationId from done event content", () => {
    const map = { home: null };
    const updated = updateConversationIdFromEvent(map, "home", "conv_abc");

    expect(getConversationIdForContext(updated, "home")).toBe("conv_abc");
    expect(getConversationIdForContext(map, "home")).toBeNull();
  });

  it("ignores non-conversationId event content", () => {
    const map = { home: "conv_existing" };
    const updated = updateConversationIdFromEvent(map, "home", "done");

    expect(updated).toBe(map);
    expect(getConversationIdForContext(updated, "home")).toBe("conv_existing");
  });

  it("clears conversationId for a context", () => {
    const map = { home: "conv_existing" };
    const updated = clearConversationContext(map, "home");

    expect(getConversationIdForContext(updated, "home")).toBeNull();
  });

  it("resets all context to home-only baseline", () => {
    const reset = resetConversationContext();

    expect(reset).toEqual({ home: null });
  });
});
