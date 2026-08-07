import { describe, expect, it } from "bun:test";
import {
  ABSENCE_MISS_THRESHOLD,
  absenceMissThresholdFor,
  AUDIO_END_VETO_MS,
  evaluateWatchedPresence,
  extractMeetingCode,
  isMeetingLeaveTitle,
  isMeetingLeaveUrl,
  LEAVE_SIGNAL_CONFIRMATIONS,
  MeetingEndMissTracker,
  normalizeMeetingUrl,
  URL_ABSENCE_MISS_THRESHOLD,
  WATCH_END_GRACE_MS,
  type WatchedMeeting,
} from "./meeting-end-detection";

const NATIVE_APPS = new Set([
  "zoom.us",
  "Microsoft Teams",
  "Webex",
  "Slack",
  "Discord",
]);

const watchedMeet: WatchedMeeting = {
  id: "https://meet.google.com/abc-defg-hij",
  title: "Product sync",
  meetingUrl: "https://meet.google.com/abc-defg-hij",
  appName: "Google Chrome",
};

const watchedZoom: WatchedMeeting = {
  id: "zoom.us::weekly standup",
  title: "Weekly standup",
  meetingUrl: null,
  appName: "zoom.us",
};

describe("meeting-end-detection helpers", () => {
  it("normalizes meeting URLs by stripping query/hash/trailing slash", () => {
    expect(
      normalizeMeetingUrl("https://meet.google.com/abc-defg-hij/?authuser=1#x")
    ).toBe("https://meet.google.com/abc-defg-hij");
  });

  it("detects leave titles", () => {
    expect(isMeetingLeaveTitle("You've left the meeting")).toBe(true);
    expect(isMeetingLeaveTitle("Rejoin | Zoom")).toBe(true);
    expect(isMeetingLeaveTitle("Rejoin the meeting")).toBe(true);
    expect(isMeetingLeaveTitle("How was the meeting quality?")).toBe(true);
    expect(isMeetingLeaveTitle("Product sync | Google Meet")).toBe(false);
    // Bare "rejoin" in unrelated copy should not fire.
    expect(isMeetingLeaveTitle("How to rejoin a gym membership")).toBe(false);
  });

  it("picks a lower absence threshold for URL-backed watches", () => {
    expect(absenceMissThresholdFor(watchedMeet)).toBe(URL_ABSENCE_MISS_THRESHOLD);
    expect(absenceMissThresholdFor(watchedZoom)).toBe(ABSENCE_MISS_THRESHOLD);
    expect(URL_ABSENCE_MISS_THRESHOLD).toBeLessThan(ABSENCE_MISS_THRESHOLD);
  });

  it("detects leave by URL navigation away from the watched meeting", () => {
    expect(
      isMeetingLeaveUrl(
        "https://meet.google.com/",
        "https://meet.google.com/abc-defg-hij"
      )
    ).toBe(true);
    expect(
      isMeetingLeaveUrl(
        "https://meet.google.com/abc-defg-hij",
        "https://meet.google.com/abc-defg-hij"
      )
    ).toBe(false);
    expect(
      isMeetingLeaveUrl(
        "https://meet.google.com/zzz-yyyy-xxx",
        "https://meet.google.com/abc-defg-hij"
      )
    ).toBe(false);
    // Empty/missing URL during tab churn is not a leave.
    expect(
      isMeetingLeaveUrl(null, "https://meet.google.com/abc-defg-hij")
    ).toBe(false);
  });

  it("exposes Granola-style end gates", () => {
    expect(WATCH_END_GRACE_MS).toBeGreaterThanOrEqual(60_000);
    expect(AUDIO_END_VETO_MS).toBeGreaterThanOrEqual(30_000);
    expect(LEAVE_SIGNAL_CONFIRMATIONS).toBeGreaterThanOrEqual(2);
  });

  it("extracts Meet-style codes", () => {
    expect(extractMeetingCode("abc-defg-hij - Google Meet")).toBe("abc-defg-hij");
  });
});

describe("evaluateWatchedPresence", () => {
  it("returns present when the watched Meet tab is still live", () => {
    const presence = evaluateWatchedPresence(
      [
        {
          windowTitle: "Product sync - Google Meet",
          meetingUrl: "https://meet.google.com/abc-defg-hij",
        },
      ],
      watchedMeet,
      NATIVE_APPS
    );
    expect(presence).toEqual({ kind: "present" });
  });

  it("returns left_signal on leave title for the watched URL", () => {
    const presence = evaluateWatchedPresence(
      [
        {
          windowTitle: "You've left the meeting - Google Meet",
          meetingUrl: "https://meet.google.com/abc-defg-hij",
        },
      ],
      watchedMeet,
      NATIVE_APPS
    );
    expect(presence).toEqual({ kind: "left_signal" });
  });

  it("returns left_signal when watched URL navigates to a non-meeting page", () => {
    const presence = evaluateWatchedPresence(
      [
        {
          windowTitle: "Google Meet",
          meetingUrl: "https://meet.google.com/",
        },
      ],
      watchedMeet,
      NATIVE_APPS
    );
    expect(presence).toEqual({ kind: "left_signal" });
  });

  it("prefers present when another live tab exists alongside a leave tab", () => {
    const presence = evaluateWatchedPresence(
      [
        {
          windowTitle: "You've left the meeting",
          meetingUrl: "https://meet.google.com/abc-defg-hij",
        },
        {
          windowTitle: "Product sync - Google Meet",
          meetingUrl: "https://meet.google.com/abc-defg-hij",
        },
      ],
      watchedMeet,
      NATIVE_APPS
    );
    expect(presence).toEqual({ kind: "present" });
  });

  it("returns absent when the watched meeting is gone", () => {
    const presence = evaluateWatchedPresence(
      [
        {
          windowTitle: "Inbox - Gmail",
          meetingUrl: "https://mail.google.com/",
        },
      ],
      watchedMeet,
      NATIVE_APPS
    );
    expect(presence).toEqual({ kind: "absent" });
  });

  it("detects Zoom leave titles for native app watches", () => {
    const presence = evaluateWatchedPresence(
      [{ windowTitle: "How was the meeting quality?", meetingUrl: null }],
      watchedZoom,
      NATIVE_APPS
    );
    expect(presence).toEqual({ kind: "left_signal" });
  });

  it("keeps Zoom present while meeting controls remain", () => {
    const presence = evaluateWatchedPresence(
      [{ windowTitle: "Weekly standup | Zoom Meeting Controls", meetingUrl: null }],
      watchedZoom,
      NATIVE_APPS
    );
    expect(presence).toEqual({ kind: "present" });
  });
});

describe("MeetingEndMissTracker", () => {
  it("ends only after the absence threshold", () => {
    const tracker = new MeetingEndMissTracker();
    for (let i = 0; i < ABSENCE_MISS_THRESHOLD - 1; i += 1) {
      expect(tracker.recordMiss()).toBe(false);
    }
    expect(tracker.recordMiss()).toBe(true);
  });

  it("supports a tighter URL-backed threshold", () => {
    const tracker = new MeetingEndMissTracker(URL_ABSENCE_MISS_THRESHOLD);
    for (let i = 0; i < URL_ABSENCE_MISS_THRESHOLD - 1; i += 1) {
      expect(tracker.recordMiss()).toBe(false);
    }
    expect(tracker.recordMiss()).toBe(true);
  });

  it("resets streak on hit", () => {
    const tracker = new MeetingEndMissTracker();
    expect(tracker.recordMiss()).toBe(false);
    expect(tracker.recordMiss()).toBe(false);
    tracker.recordHit();
    expect(tracker.getMissCount()).toBe(0);
    expect(tracker.recordMiss()).toBe(false);
  });
});
