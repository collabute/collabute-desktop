import { describe, expect, it } from "bun:test";
import type { RecordingState } from "@shared/types";
import {
  getLiveRecordingElapsedSeconds,
  isOnlyVolatileRecordingChange,
  publishLiveRecordingState,
  subscribeLiveRecordingElapsed,
} from "./live-recording-state";

const base: RecordingState = {
  status: "recording",
  meetingId: "meeting-1",
  meetingName: "Standup",
  startTime: 1_000,
  elapsedSeconds: 10,
  isPaused: false,
  audioLevel: 0.2,
  mode: "STANDARD",
  modeConfidence: 0.9,
  lastMicSpeechAt: null,
  lastSystemSpeechAt: null,
  scheduledStart: null,
  scheduledEnd: null,
  twoAttendeeSpeakerAttribution: false,
};

describe("isOnlyVolatileRecordingChange", () => {
  it("is true when only elapsedSeconds and audioLevel changed", () => {
    expect(
      isOnlyVolatileRecordingChange(base, {
        ...base,
        elapsedSeconds: 11,
        audioLevel: 0.7,
      })
    ).toBe(true);
    expect(isOnlyVolatileRecordingChange(base, { ...base })).toBe(true);
    expect(isOnlyVolatileRecordingChange(base, base)).toBe(true);
  });

  it("ignores speech-activity and mode-confidence ticks", () => {
    expect(
      isOnlyVolatileRecordingChange(base, {
        ...base,
        elapsedSeconds: 11,
        lastMicSpeechAt: 10_500,
        lastSystemSpeechAt: 10_800,
        modeConfidence: 0.95,
      })
    ).toBe(true);
    expect(
      isOnlyVolatileRecordingChange(base, { ...base, lastMicSpeechAt: 5 })
    ).toBe(true);
    expect(
      isOnlyVolatileRecordingChange(base, { ...base, lastSystemSpeechAt: 5 })
    ).toBe(true);
    expect(
      isOnlyVolatileRecordingChange(base, { ...base, modeConfidence: 0.5 })
    ).toBe(true);
  });

  it("does not ignore a mode change alongside volatile fields", () => {
    expect(
      isOnlyVolatileRecordingChange(base, {
        ...base,
        mode: "MEETING_ROOM",
        modeConfidence: 0.6,
        lastSystemSpeechAt: 10_800,
      })
    ).toBe(false);
  });

  it("is false when any other field changed", () => {
    const changes: Partial<RecordingState>[] = [
      { status: "paused", isPaused: true },
      { meetingId: "meeting-2" },
      { meetingName: "Retro" },
      { startTime: 2_000 },
      { mode: "MEETING_ROOM" },
      { scheduledEnd: "2026-01-01T00:00:00Z" },
      { twoAttendeeSpeakerAttribution: true },
    ];
    for (const change of changes) {
      expect(
        isOnlyVolatileRecordingChange(base, {
          ...base,
          elapsedSeconds: 11,
          ...change,
        })
      ).toBe(false);
    }
  });

  it("is false when either side is missing", () => {
    expect(isOnlyVolatileRecordingChange(null, base)).toBe(false);
    expect(isOnlyVolatileRecordingChange(base, null)).toBe(false);
    expect(isOnlyVolatileRecordingChange(null, null)).toBe(true);
  });
});

describe("live recording store", () => {
  it("notifies subscribers only when the elapsed time changes", () => {
    let calls = 0;
    const unsubscribe = subscribeLiveRecordingElapsed(() => {
      calls += 1;
    });
    publishLiveRecordingState(base);
    expect(getLiveRecordingElapsedSeconds()).toBe(10);
    const afterFirst = calls;
    publishLiveRecordingState({ ...base, meetingName: "Renamed" });
    expect(calls).toBe(afterFirst);
    publishLiveRecordingState({ ...base, elapsedSeconds: 11 });
    expect(calls).toBe(afterFirst + 1);
    expect(getLiveRecordingElapsedSeconds()).toBe(11);
    unsubscribe();
    publishLiveRecordingState(null);
    expect(getLiveRecordingElapsedSeconds()).toBeNull();
    expect(calls).toBe(afterFirst + 1);
  });
});
