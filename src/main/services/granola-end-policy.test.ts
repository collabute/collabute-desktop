import { describe, expect, it } from "bun:test";
import { evaluateGranolaEnd } from "./granola-end-policy";
import {
  DUAL_SILENCE_MS,
  WATCH_END_GRACE_MS,
} from "./meeting-end-detection";

const base = {
  now: 1_000_000,
  watchStartedAt: 1_000_000 - WATCH_END_GRACE_MS - 1_000,
  lastSpeechAt: null as number | null,
  lastMicSpeechAt: null as number | null,
  lastSystemSpeechAt: null as number | null,
  powerState: "awake" as const,
  presence: { kind: "present" } as const,
};

describe("evaluateGranolaEnd", () => {
  it("ends on system sleep even during grace", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        watchStartedAt: base.now - 1_000,
        powerState: "sleeping",
      })
    ).toEqual({ action: "end", reason: "sleep" });
  });

  it("never ends in the first 5 minutes even with no audio", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        watchStartedAt: base.now - WATCH_END_GRACE_MS + 1_000,
        lastMicSpeechAt: null,
        lastSystemSpeechAt: null,
      })
    ).toEqual({ action: "continue", deferReason: "grace" });
  });

  it("stays running after grace while desktop audio is still flowing", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        lastMicSpeechAt: null,
        lastSystemSpeechAt: base.now - 5_000,
      })
    ).toEqual({ action: "continue", deferReason: "recent_audio" });
  });

  it("stays running after grace while the user is still speaking", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        lastMicSpeechAt: base.now - 5_000,
        lastSystemSpeechAt: null,
      })
    ).toEqual({ action: "continue", deferReason: "recent_audio" });
  });

  it("ends after grace when both desktop and mic have been quiet", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        lastMicSpeechAt: base.now - DUAL_SILENCE_MS - 1_000,
        lastSystemSpeechAt: base.now - DUAL_SILENCE_MS - 1_000,
      })
    ).toEqual({ action: "end", reason: "silence" });
  });

  it("ends after grace when neither channel has ever produced audio", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        lastSpeechAt: null,
        lastMicSpeechAt: null,
        lastSystemSpeechAt: null,
      })
    ).toEqual({ action: "end", reason: "silence" });
  });

  it("does not end on a missed window while call audio is still present", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "absent" },
        lastMicSpeechAt: null,
        lastSystemSpeechAt: base.now - 1_000,
      })
    ).toEqual({ action: "continue", deferReason: "recent_audio" });
  });
});
