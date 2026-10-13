import { describe, expect, it } from "bun:test";
import {
  evictHomeSessionMessages,
  prefetchHomeSessionMessages,
  takeHomeSessionMessages,
} from "./home-session-message-cache";

describe("home session message cache", () => {
  it("reuses a hover prefetch when the chat opens", async () => {
    let calls = 0;
    const load = async (sessionId: string) => {
      calls += 1;
      return { messages: [sessionId] };
    };

    prefetchHomeSessionMessages("session-hit", load);
    const result = await takeHomeSessionMessages("session-hit", load);

    expect(result).toEqual({ messages: ["session-hit"] });
    expect(calls).toBe(1);
  });

  it("loads again when the hover prefetch fails", async () => {
    let calls = 0;
    const load = async (sessionId: string) => {
      calls += 1;
      if (calls === 1) {
        throw new Error("offline");
      }
      return { messages: [sessionId] };
    };

    prefetchHomeSessionMessages("session-retry", load);
    const result = await takeHomeSessionMessages("session-retry", load);

    expect(result).toEqual({ messages: ["session-retry"] });
    expect(calls).toBe(2);
  });

  it("forgets a prefetched chat after it is deleted", async () => {
    let calls = 0;
    const load = async (sessionId: string) => {
      calls += 1;
      return { messages: [sessionId, calls] };
    };

    prefetchHomeSessionMessages("session-deleted", load);
    await Promise.resolve();
    evictHomeSessionMessages("session-deleted");
    const result = await takeHomeSessionMessages("session-deleted", load);

    expect(result).toEqual({ messages: ["session-deleted", 2] });
    expect(calls).toBe(2);
  });
});
