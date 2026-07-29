import { describe, expect, it } from "bun:test";
import { ChatRequestRegistry } from "./chat-request-registry";

describe("ChatRequestRegistry", () => {
  it("atomically aborts the previous request when a new session is registered", () => {
    const registry = new ChatRequestRegistry();
    const first = new AbortController();
    const second = new AbortController();

    registry.register(7, "session-1", first);
    registry.register(7, "session-2", second);

    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);
    expect(registry.has(7, "session-2")).toBe(true);
  });

  it("aborts a duplicate start that reuses the same session ID", () => {
    const registry = new ChatRequestRegistry();
    const first = new AbortController();
    const replacement = new AbortController();

    registry.register(7, "session-1", first);
    registry.register(7, "session-1", replacement);

    expect(first.signal.aborted).toBe(true);
    expect(replacement.signal.aborted).toBe(false);
  });

  it("only cancels the matching renderer session", () => {
    const registry = new ChatRequestRegistry();
    const controller = new AbortController();
    registry.register(7, "session-1", controller);

    expect(registry.cancel(7, "stale-session")).toBe(false);
    expect(controller.signal.aborted).toBe(false);
    expect(registry.cancel(7, "session-1")).toBe(true);
    expect(controller.signal.aborted).toBe(true);
  });

  it("does not let an old completion remove the replacement request", () => {
    const registry = new ChatRequestRegistry();
    const first = new AbortController();
    const second = new AbortController();
    registry.register(7, "session-1", first);
    registry.register(7, "session-2", second);

    registry.complete(7, "session-1", first);

    expect(registry.has(7, "session-2")).toBe(true);
  });

  it("aborts the active request when its renderer is destroyed", () => {
    const registry = new ChatRequestRegistry();
    const controller = new AbortController();
    registry.register(7, "session-1", controller);

    expect(registry.cancelSender(7)).toBe(true);
    expect(controller.signal.aborted).toBe(true);
    expect(registry.has(7, "session-1")).toBe(false);
  });
});
