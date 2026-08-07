import { describe, expect, it } from "bun:test";
import {
  CALENDAR_END_SLACK_MS,
  evaluateGranolaEnd,
  SILENCE_END_MS,
} from "./granola-end-policy";
import {
  ABSENCE_MISS_THRESHOLD,
  AUDIO_END_VETO_MS,
  LEAVE_SIGNAL_CONFIRMATIONS,
  WATCH_END_GRACE_MS,
} from "./meeting-end-detection";

const base = {
  now: 1_000_000,
  watchStartedAt: 1_000_000 - WATCH_END_GRACE_MS - 1_000,
  leaveConfirmations: 0,
  absenceMisses: 0,
  lastSpeechAt: 1_000_000 - AUDIO_END_VETO_MS - 1_000,
  hasHeardSpeech: true,
  scheduledEndIso: null as string | null,
  powerState: "awake" as const,
};

describe("evaluateGranolaEnd", () => {
  it("ends on system sleep", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "present" },
        powerState: "sleeping",
      })
    ).toEqual({ action: "end", reason: "sleep" });
  });

  it("defers during start grace", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "absent" },
        watchStartedAt: base.now - 1_000,
        absenceMisses: ABSENCE_MISS_THRESHOLD,
      })
    ).toEqual({ action: "continue", deferReason: "grace" });
  });

  it("ends after long silence even if the call tab is still open", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "present" },
        lastSpeechAt: base.now - SILENCE_END_MS,
      })
    ).toEqual({ action: "end", reason: "silence" });
  });

  it("does not end on leave title until confirmations and quiet", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "left_signal" },
        leaveConfirmations: 1,
      })
    ).toEqual({ action: "continue" });

    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "left_signal" },
        leaveConfirmations: LEAVE_SIGNAL_CONFIRMATIONS,
        lastSpeechAt: base.now - 1_000,
      })
    ).toEqual({ action: "continue", deferReason: "recent_audio" });

    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "left_signal" },
        leaveConfirmations: LEAVE_SIGNAL_CONFIRMATIONS,
      })
    ).toEqual({ action: "end", reason: "left_signal" });
  });

  it("ends on confirmed absence when quiet", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "absent" },
        absenceMisses: ABSENCE_MISS_THRESHOLD,
      })
    ).toEqual({ action: "end", reason: "absent" });
  });

  it("uses calendar end as a boost when call software is gone and quiet", () => {
    const scheduledEnd = new Date(
      base.now - CALENDAR_END_SLACK_MS - 1_000
    ).toISOString();

    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "absent" },
        absenceMisses: ABSENCE_MISS_THRESHOLD,
        scheduledEndIso: scheduledEnd,
        lastSpeechAt: base.now - 3 * 60_000,
      })
    ).toEqual({ action: "end", reason: "calendar_end" });
  });

  it("does not end on calendar alone while call software is still present", () => {
    const scheduledEnd = new Date(
      base.now - CALENDAR_END_SLACK_MS - 1_000
    ).toISOString();

    expect(
      evaluateGranolaEnd({
        ...base,
        presence: { kind: "present" },
        scheduledEndIso: scheduledEnd,
        lastSpeechAt: base.now - 3 * 60_000,
      })
    ).toEqual({ action: "continue", deferReason: "present" });
  });
});
