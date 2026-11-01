import { describe, expect, it } from "bun:test";
import { getVoiceTurnGate, spokenAudioDurationMs } from "./voice-agent";

describe("getVoiceTurnGate", () => {
  it("recognizes the Obvee and payment gates only", () => {
    expect(getVoiceTurnGate("OBVEE_MINUTES_EXHAUSTED")).toBe(
      "OBVEE_MINUTES_EXHAUSTED"
    );
    expect(getVoiceTurnGate("PLAN_REQUIRED_PRO")).toBe("PLAN_REQUIRED_PRO");
    expect(getVoiceTurnGate("PAST_DUE")).toBe("PAST_DUE");
    expect(getVoiceTurnGate("FREE_QUOTA_EXCEEDED")).toBeNull();
    expect(getVoiceTurnGate(undefined)).toBeNull();
  });
});

describe("spokenAudioDurationMs", () => {
  it("measures first to last speech", () => {
    expect(
      spokenAudioDurationMs({
        listenStartedAt: 1_000,
        firstSpeechAt: 2_000,
        lastSpeechAt: 4_500,
        endedAt: 6_000,
        maxMs: 60_000,
      })
    ).toBe(2_500);
  });

  it("falls back to the whole listen when no level read as speech", () => {
    expect(
      spokenAudioDurationMs({
        listenStartedAt: 1_000,
        firstSpeechAt: 0,
        lastSpeechAt: 0,
        endedAt: 3_200,
        maxMs: 60_000,
      })
    ).toBe(2_200);
  });

  it("clamps to the turn limit and never goes negative", () => {
    expect(
      spokenAudioDurationMs({
        listenStartedAt: 0,
        firstSpeechAt: 1,
        lastSpeechAt: 120_000,
        endedAt: 120_000,
        maxMs: 60_000,
      })
    ).toBe(60_000);
    expect(
      spokenAudioDurationMs({
        listenStartedAt: 0,
        firstSpeechAt: 0,
        lastSpeechAt: 0,
        endedAt: 0,
        maxMs: 60_000,
      })
    ).toBe(0);
  });
});
