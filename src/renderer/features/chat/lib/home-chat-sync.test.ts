import { describe, expect, it } from "bun:test";
import type { HomeChatSyncMessage } from "@shared/types";
import { createCoalescedHomeSessionSync } from "./home-chat-sync";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

describe("createCoalescedHomeSessionSync", () => {
  it("serializes overlapping writes and coalesces queued snapshots to the newest", async () => {
    const firstWrite = deferred();
    const calls: string[][] = [];
    const writer = createCoalescedHomeSessionSync(
      async (_sessionId, messages) => {
        calls.push(messages.map((message) => message.content));
        if (calls.length === 1) {
          await firstWrite.promise;
        }
      }
    );
    const snapshot = (content: string): HomeChatSyncMessage[] => [
      { role: "assistant", content },
    ];

    const first = writer.sync("session-1", snapshot("old"));
    const second = writer.sync("session-1", snapshot("newer"));
    const third = writer.sync("session-1", snapshot("newest"));

    expect(calls).toEqual([["old"]]);

    firstWrite.resolve();
    await Promise.all([first, second, third]);

    expect(calls).toEqual([["old"], ["newest"]]);
  });

  it("does not strand a snapshot queued while the prior runner is settling", async () => {
    const firstWrite = deferred();
    const calls: string[] = [];
    const writer = createCoalescedHomeSessionSync(
      async (_sessionId, messages) => {
        calls.push(messages[0]?.content ?? "");
        if (calls.length === 1) {
          await firstWrite.promise;
        }
      }
    );

    const first = writer.sync("session-1", [
      { role: "assistant", content: "first" },
    ]);
    firstWrite.resolve();

    const settlingWrite = Promise.resolve()
      .then(() => undefined)
      .then(() =>
        writer.sync("session-1", [
          { role: "assistant", content: "queued while settling" },
        ])
      );

    await Promise.all([first, settlingWrite]);

    expect(calls).toEqual(["first", "queued while settling"]);
  });

  it("allows different home sessions to sync independently", async () => {
    const firstSessionWrite = deferred();
    const calls: string[] = [];
    const writer = createCoalescedHomeSessionSync(async (sessionId) => {
      calls.push(sessionId);
      if (sessionId === "session-1") {
        await firstSessionWrite.promise;
      }
    });

    const first = writer.sync("session-1", [
      { role: "assistant", content: "one" },
    ]);
    await writer.sync("session-2", [{ role: "assistant", content: "two" }]);

    expect(calls).toEqual(["session-1", "session-2"]);
    firstSessionWrite.resolve();
    await first;
  });
});
