import { describe, expect, it } from "bun:test";
import { evaluateGranolaEnd } from "./granola-end-policy";
import {
  ABSENT_SILENCE_MS,
  CALENDAR_END_OVERRUN_MS,
  CALENDAR_END_SILENCE_MS,
  DUAL_SILENCE_MS,
  LEFT_SIGNAL_SILENCE_MS,
  NO_CALL_APP_SILENCE_MS,
  ROOM_CALENDAR_END_SILENCE_MS,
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
        hasCallApp: true,
        lastMicSpeechAt: base.now - DUAL_SILENCE_MS - 1_000,
        lastSystemSpeechAt: base.now - DUAL_SILENCE_MS - 1_000,
      })
    ).toEqual({ action: "end", reason: "silence" });
  });

  it("ends after grace when neither channel has ever produced audio", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        hasCallApp: true,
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

  it("never ends a paused recording, whose audio is dropped", () => {
    expect(evaluateGranolaEnd({ ...base, paused: true })).toEqual({
      action: "continue",
      deferReason: "paused",
    });
  });

  it("ends sooner after a confirmed leave screen once both channels are quiet", () => {
    const quietFor = (ms: number) => ({
      ...base,
      leaveConfirmed: true,
      lastMicSpeechAt: base.now - ms,
      lastSystemSpeechAt: base.now - ms,
    });
    expect(evaluateGranolaEnd(quietFor(LEFT_SIGNAL_SILENCE_MS))).toEqual({
      action: "end",
      reason: "left_signal",
    });
    expect(evaluateGranolaEnd(quietFor(LEFT_SIGNAL_SILENCE_MS - 1_000))).toEqual(
      { action: "continue", deferReason: "recent_audio" }
    );
  });

  it("never ends on a missing call window while the call still has audio", () => {
    expect(
      evaluateGranolaEnd({
        ...base,
        absenceConfirmed: true,
        lastSystemSpeechAt: base.now - 2_000,
      })
    ).toEqual({ action: "continue", deferReason: "recent_audio" });
    expect(
      evaluateGranolaEnd({
        ...base,
        absenceConfirmed: true,
        lastMicSpeechAt: base.now - ABSENT_SILENCE_MS,
        lastSystemSpeechAt: base.now - ABSENT_SILENCE_MS,
      })
    ).toEqual({ action: "end", reason: "absent" });
  });

  it("ends a meeting well past its calendar end after a shorter quiet spell", () => {
    const input = {
      ...base,
      scheduledEndAt: base.now - CALENDAR_END_OVERRUN_MS,
      lastMicSpeechAt: base.now - CALENDAR_END_SILENCE_MS,
      lastSystemSpeechAt: null,
    };
    expect(evaluateGranolaEnd(input)).toEqual({
      action: "end",
      reason: "calendar_end",
    });
    // Before the overrun, the plain quiet rule applies.
    expect(
      evaluateGranolaEnd({ ...input, scheduledEndAt: base.now })
    ).toEqual({ action: "continue", deferReason: "recent_audio" });
  });

  it("ignores the calendar end for a call it can watch, or an event that ended before recording", () => {
    const input = {
      ...base,
      scheduledEndAt: base.now - CALENDAR_END_OVERRUN_MS,
      lastMicSpeechAt: base.now - CALENDAR_END_SILENCE_MS,
      lastSystemSpeechAt: null,
    };
    expect(evaluateGranolaEnd({ ...input, hasCallApp: true })).toEqual({
      action: "continue",
      deferReason: "recent_audio",
    });
    expect(
      evaluateGranolaEnd({ ...input, scheduledEndAt: base.watchStartedAt - 1 })
    ).toEqual({ action: "continue", deferReason: "recent_audio" });
  });

  describe("with no call app", () => {
    const quietFor = (ms: number) => ({
      ...base,
      hasHeardSpeech: true,
      lastSpeechAt: base.now - ms,
      lastMicSpeechAt: base.now - ms,
      lastSystemSpeechAt: null,
    });

    it("needs the long quiet window once speech was heard", () => {
      expect(evaluateGranolaEnd(quietFor(DUAL_SILENCE_MS))).toEqual({
        action: "continue",
        deferReason: "recent_audio",
      });
      expect(evaluateGranolaEnd(quietFor(NO_CALL_APP_SILENCE_MS - 1_000))).toEqual(
        { action: "continue", deferReason: "recent_audio" }
      );
      expect(evaluateGranolaEnd(quietFor(NO_CALL_APP_SILENCE_MS))).toEqual({
        action: "end",
        reason: "silence",
      });
    });

    it("never ends on silence a recording that has heard nothing", () => {
      expect(
        evaluateGranolaEnd({
          ...base,
          watchStartedAt: base.now - 2 * 60 * 60_000,
          hasHeardSpeech: false,
        })
      ).toEqual({ action: "continue", deferReason: "no_speech" });
    });

    it("never ends a meeting room on silence", () => {
      expect(
        evaluateGranolaEnd({
          ...quietFor(2 * 60 * 60_000),
          meetingRoom: true,
        })
      ).toEqual({ action: "continue", deferReason: "meeting_room" });
    });

    it("still ends a meeting room on sleep", () => {
      expect(
        evaluateGranolaEnd({ ...base, meetingRoom: true, powerState: "sleeping" })
      ).toEqual({ action: "end", reason: "sleep" });
    });

    it("ends a meeting room past its calendar end after the longer room quiet", () => {
      const room = (quietMs: number) => ({
        ...quietFor(quietMs),
        meetingRoom: true,
        scheduledEndAt: base.now - CALENDAR_END_OVERRUN_MS,
      });
      expect(evaluateGranolaEnd(room(CALENDAR_END_SILENCE_MS))).toMatchObject({
        action: "continue",
      });
      expect(evaluateGranolaEnd(room(ROOM_CALENDAR_END_SILENCE_MS))).toEqual({
        action: "end",
        reason: "calendar_end",
      });
    });

    it("ends past the calendar end even if nothing was heard", () => {
      expect(
        evaluateGranolaEnd({
          ...base,
          hasHeardSpeech: false,
          scheduledEndAt: base.now - CALENDAR_END_OVERRUN_MS,
        })
      ).toEqual({ action: "end", reason: "calendar_end" });
    });

    it("leaves recordings tied to a call app on the short window", () => {
      expect(
        evaluateGranolaEnd({
          ...quietFor(DUAL_SILENCE_MS),
          hasCallApp: true,
          meetingRoom: true,
          hasHeardSpeech: false,
        })
      ).toEqual({ action: "end", reason: "silence" });
    });
  });
});
