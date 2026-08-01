import { describe, expect, it } from "bun:test";
import {
  getBriefingMeetingMeta,
  getBriefingMeetingProvider,
  resolveBriefingMeetingStatus,
  type BriefingMeetingItem,
} from "./briefing-meeting";

describe("getBriefingMeetingProvider", () => {
  it("recognizes supported meeting providers and falls back to calendar", () => {
    expect(
      getBriefingMeetingProvider("https://meet.google.com/abc-defg-hij")
    ).toBe("google-meet");
    expect(getBriefingMeetingProvider("https://collabute.zoom.us/j/123")).toBe(
      "zoom"
    );
    expect(
      getBriefingMeetingProvider(
        "https://teams.microsoft.com/l/meetup-join/123"
      )
    ).toBe("teams");
    expect(getBriefingMeetingProvider(null)).toBe("calendar");
  });
});

describe("getBriefingMeetingMeta", () => {
  it("formats upcoming meetings as compact relative date labels", () => {
    const meeting: BriefingMeetingItem = {
      id: "event-1",
      title: "Weekly sync",
      kind: "upcoming",
      provider: "google-meet",
      startTime: "2026-07-23T09:30:00",
    };

    expect(
      getBriefingMeetingMeta(meeting, new Date("2026-07-23T08:00:00"))
    ).toBe("Today · 9:30 AM");
  });

  it("shows the useful completion state", () => {
    expect(
      getBriefingMeetingMeta({
        id: "meeting-1",
        title: "Weekly sync",
        kind: "completed",
        provider: "calendar",
        status: "TRANSCRIPT_READY",
      })
    ).toBe("Transcript ready");
  });
});

describe("resolveBriefingMeetingStatus", () => {
  it("prefers a refreshed terminal status over the stale post-recording snapshot", () => {
    expect(
      resolveBriefingMeetingStatus(
        { id: "meeting-1", status: "PROCESSING" },
        { id: "meeting-1", status: "COMPLETED" }
      )
    ).toBe("COMPLETED");
  });

  it("does not apply placeholder detail from a different meeting", () => {
    expect(
      resolveBriefingMeetingStatus(
        { id: "meeting-2", status: "PROCESSING" },
        { id: "meeting-1", status: "COMPLETED" }
      )
    ).toBe("PROCESSING");
  });
});
