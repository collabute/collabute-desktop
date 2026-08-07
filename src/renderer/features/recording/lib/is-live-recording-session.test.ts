import { describe, expect, it } from "bun:test";
import {
  isLiveRecordingForMeeting,
  isLiveRecordingSession,
} from "./is-live-recording-session";

describe("isLiveRecordingSession", () => {
  it("treats starting, recording, and paused as live", () => {
    expect(isLiveRecordingSession("starting")).toBe(true);
    expect(isLiveRecordingSession("recording")).toBe(true);
    expect(isLiveRecordingSession("paused")).toBe(true);
  });

  it("excludes idle and terminal statuses", () => {
    expect(isLiveRecordingSession("idle")).toBe(false);
    expect(isLiveRecordingSession("stopping")).toBe(false);
    expect(isLiveRecordingSession("processing")).toBe(false);
    expect(isLiveRecordingSession(null)).toBe(false);
  });
});

describe("isLiveRecordingForMeeting", () => {
  it("requires matching meeting id", () => {
    expect(
      isLiveRecordingForMeeting(
        { status: "recording", meetingId: "m-1" },
        "m-1"
      )
    ).toBe(true);
    expect(
      isLiveRecordingForMeeting(
        { status: "starting", meetingId: "m-1" },
        "m-2"
      )
    ).toBe(false);
    expect(isLiveRecordingForMeeting(null, "m-1")).toBe(false);
  });
});
