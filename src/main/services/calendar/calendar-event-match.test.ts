import { describe, expect, it } from "bun:test";
import type { CalendarEvent } from "../../../shared/types";
import {
  findMatchingCalendarEvent,
  isEventAroundNow,
  resolveRecordingMeetingUrl,
} from "./calendar-event-match";

const NOW = Date.parse("2026-11-26T15:00:00.000Z");
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

function event(
  id: string,
  overrides: Partial<CalendarEvent> & { startOffsetMs?: number } = {}
): CalendarEvent {
  const { startOffsetMs = 0, ...rest } = overrides;
  const start = NOW + startOffsetMs;
  return {
    id,
    title: "Weekly sync",
    startTime: new Date(start).toISOString(),
    endTime: new Date(start + 30 * MINUTE).toISOString(),
    meetingUrl: null,
    attendees: ["me@example.com", "other@example.com"],
    ...rest,
  };
}

describe("findMatchingCalendarEvent", () => {
  it("ignores an exact title match next week", () => {
    const match = findMatchingCalendarEvent({
      title: "Weekly sync",
      events: [event("next-week", { startOffsetMs: 7 * DAY })],
      now: NOW,
    });
    expect(match).toBeNull();
  });

  it("ignores a fuzzy title match later this week", () => {
    const match = findMatchingCalendarEvent({
      title: "Weekly sync - Google Chrome",
      events: [
        event("later", { title: "Weekly sync with Acme", startOffsetMs: DAY }),
      ],
      now: NOW,
    });
    expect(match).toBeNull();
  });

  it("uses a title match happening now", () => {
    const match = findMatchingCalendarEvent({
      title: "Weekly sync",
      events: [
        event("next-week", { startOffsetMs: 7 * DAY }),
        event("now", { startOffsetMs: -5 * MINUTE }),
      ],
      now: NOW,
    });
    expect(match?.id).toBe("now");
  });

  it("uses a fuzzy title match starting within 15 minutes", () => {
    const match = findMatchingCalendarEvent({
      title: "Weekly sync",
      events: [
        event("soon", {
          title: "Weekly sync with Acme",
          startOffsetMs: 10 * MINUTE,
        }),
      ],
      now: NOW,
    });
    expect(match?.id).toBe("soon");
  });

  it("does not title match events without usable times", () => {
    const match = findMatchingCalendarEvent({
      title: "Weekly sync",
      events: [event("no-times", { startTime: "", endTime: "not a date" })],
      now: NOW,
    });
    expect(match).toBeNull();
  });

  it("rejects a title match whose link differs from the call link", () => {
    const match = findMatchingCalendarEvent({
      title: "Weekly sync",
      meetingUrl: "https://meet.google.com/abc-defg-hij",
      events: [
        event("other-call", {
          meetingUrl: "https://meet.google.com/zzz-zzzz-zzz",
        }),
      ],
      now: NOW,
    });
    expect(match).toBeNull();
  });

  it("keeps a title match whose event has no link", () => {
    const match = findMatchingCalendarEvent({
      title: "Weekly sync",
      meetingUrl: "https://meet.google.com/abc-defg-hij",
      events: [event("no-link", { meetingUrl: null })],
      now: NOW,
    });
    expect(match?.id).toBe("no-link");
  });

  it("picks the current occurrence of a recurring meeting by URL", () => {
    const url = "https://zoom.us/j/123456789";
    const match = findMatchingCalendarEvent({
      meetingUrl: `${url}?pwd=secret`,
      events: [
        event("yesterday", { meetingUrl: url, startOffsetMs: -DAY }),
        event("tomorrow", { meetingUrl: url, startOffsetMs: DAY }),
        event("today", { meetingUrl: url, startOffsetMs: -10 * MINUTE }),
        event("next-week", { meetingUrl: url, startOffsetMs: 7 * DAY }),
      ],
      now: NOW,
    });
    expect(match?.id).toBe("today");
  });

  it("picks the nearest upcoming occurrence when none is in progress", () => {
    const url = "https://zoom.us/j/123456789";
    const match = findMatchingCalendarEvent({
      meetingUrl: url,
      events: [
        event("next-week", { meetingUrl: url, startOffsetMs: 7 * DAY }),
        event("in-five", { meetingUrl: url, startOffsetMs: 5 * MINUTE }),
      ],
      now: NOW,
    });
    expect(match?.id).toBe("in-five");
  });

  it("still matches by event id regardless of time", () => {
    const match = findMatchingCalendarEvent({
      calendarEventId: "next-week",
      title: "Something else",
      events: [event("now"), event("next-week", { startOffsetMs: 7 * DAY })],
      now: NOW,
    });
    expect(match?.id).toBe("next-week");
  });

  it("logs through the given logger", () => {
    const messages: string[] = [];
    findMatchingCalendarEvent({
      title: "Nothing",
      events: [],
      now: NOW,
      log: (message) => messages.push(message),
    });
    expect(messages).toEqual([
      "[Main] Matching calendar event for current call:",
      "[Main] No calendar event matched current call",
    ]);
  });
});

describe("isEventAroundNow", () => {
  it("accepts events that ended within 15 minutes", () => {
    expect(
      isEventAroundNow(event("ended", { startOffsetMs: -40 * MINUTE }), NOW)
    ).toBe(true);
  });

  it("rejects events that ended more than 15 minutes ago", () => {
    expect(
      isEventAroundNow(event("old", { startOffsetMs: -50 * MINUTE }), NOW)
    ).toBe(false);
  });

  it("rejects events starting more than 15 minutes from now", () => {
    expect(
      isEventAroundNow(event("later", { startOffsetMs: 20 * MINUTE }), NOW)
    ).toBe(false);
  });
});

describe("resolveRecordingMeetingUrl", () => {
  it("keeps the detected call URL over the event's URL", () => {
    expect(
      resolveRecordingMeetingUrl("https://meet.google.com/abc-defg-hij", {
        meetingUrl: "https://meet.google.com/zzz-zzzz-zzz",
      })
    ).toBe("https://meet.google.com/abc-defg-hij");
  });

  it("falls back to the event's URL when no call URL was detected", () => {
    expect(
      resolveRecordingMeetingUrl(null, {
        meetingUrl: "https://meet.google.com/zzz-zzzz-zzz",
      })
    ).toBe("https://meet.google.com/zzz-zzzz-zzz");
  });

  it("returns null when neither has a URL", () => {
    expect(resolveRecordingMeetingUrl(undefined, { meetingUrl: null })).toBe(
      null
    );
  });
});
