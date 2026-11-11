import { describe, expect, it } from "bun:test";
import { dictationLifecycleLine } from "./dictation-lifecycle-log";

describe("dictationLifecycleLine", () => {
  it("says when a live Flow conversation ends", () => {
    expect(dictationLifecycleLine({ kind: "live-end", listenedMs: 4200 })).toBe(
      "[Dictation] Live Flow ended after 4200 ms"
    );
  });

  it("says when a dictation starts", () => {
    expect(dictationLifecycleLine({ kind: "start", mode: "dictate" })).toBe(
      "[Dictation] Started (dictate)"
    );
  });

  it("gives a finish its durations and character counts", () => {
    expect(
      dictationLifecycleLine({
        kind: "finish",
        mode: "dictate",
        listenedMs: 4_210.6,
        heardChars: 42,
        outputChars: 40,
        action: "paste",
        stopToDoneMs: 830,
        cleanMs: 410,
      })
    ).toBe(
      "[Dictation] Finished (dictate): listened 4211 ms, heard 42 chars, pasted 40 chars, done 830 ms after the finish tap, clean-up 410 ms"
    );
    expect(
      dictationLifecycleLine({
        kind: "finish",
        mode: "dictate",
        listenedMs: 1_000,
        heardChars: 0,
        action: "nothing",
      })
    ).toBe(
      "[Dictation] Finished (dictate): listened 1000 ms, heard 0 chars, nothing to paste"
    );
    expect(
      dictationLifecycleLine({
        kind: "finish",
        mode: "agent",
        listenedMs: 2_000,
        heardChars: 12,
        outputChars: 12,
        action: "agent",
      })
    ).toBe(
      "[Dictation] Finished (agent): listened 2000 ms, heard 12 chars, sent to Flow 12 chars"
    );
  });

  it("gives cancels and failures their duration", () => {
    expect(
      dictationLifecycleLine({
        kind: "cancel",
        mode: "agent",
        listenedMs: 10_050,
        reason: "discarded",
      })
    ).toBe("[Dictation] Cancelled (agent) after 10050 ms: discarded");
    expect(
      dictationLifecycleLine({ kind: "fail", mode: "dictate", listenedMs: NaN })
    ).toBe("[Dictation] Failed (dictate) after ?");
  });

  it("has no field that could carry the words", () => {
    // The type takes counts only; a line never includes free text beyond
    // the fixed reason a caller passes.
    const line = dictationLifecycleLine({
      kind: "finish",
      mode: "dictate",
      listenedMs: 1,
      heardChars: "secret words".length,
      outputChars: 12,
      action: "paste",
    });
    expect(line).not.toContain("secret");
  });
});
