import { describe, expect, it } from "bun:test";
import type { CalendarEvent } from "../../../shared/types";
import {
  findMatchingCalendarEvent,
  isAllDayEvent,
  isEventAroundNow,
  isFuzzyMeetingTitleMatch,
  isGenericMeetingTitle,
  meetingUrlKey,
  meetingUrlsConflict,
  normalizeMeetingMatchText,
  resolveRecordingMeetingUrl,
} from "./calendar-event-match";

const NOW = Date.parse("2026-11-26T15:00:00.000Z");
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const MEET_URL = "https://meet.google.com/abc-defg-hij";
const OTHER_MEET_URL = "https://meet.google.com/zzz-zzzz-zzz";
const TEAMS_THREAD = "19%3ameeting_NjQ1ZTk2%40thread.v2";
const TEAMS_URL = `https://teams.microsoft.com/l/meetup-join/${TEAMS_THREAD}/0?context=%7b%22Tid%22%3a%22abc%22%7d`;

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

function allDayEvent(id: string, overrides: Partial<CalendarEvent> = {}) {
  return event(id, {
    startTime: "2026-11-26T00:00:00.000Z",
    endTime: "2026-11-27T00:00:00.000Z",
    ...overrides,
  });
}

describe("meetingUrlKey", () => {
  it("keys Meet links by meeting code", () => {
    expect(meetingUrlKey(MEET_URL)).toBe("meet:abc-defg-hij");
    expect(meetingUrlKey("https://meet.google.com/_meet/abc-defg-hij")).toBe(
      "meet:abc-defg-hij"
    );
    expect(
      meetingUrlKey("https://meet.google.com/abc-defg-hij?authuser=0")
    ).toBe("meet:abc-defg-hij");
    expect(meetingUrlKey("meet.google.com/ABC-DEFG-HIJ/")).toBe(
      "meet:abc-defg-hij"
    );
  });

  it("treats a Meet link without a meeting code as unknown", () => {
    expect(meetingUrlKey("https://meet.google.com/landing")).toBeNull();
  });

  it("keys Zoom links by numeric meeting id", () => {
    const urls = [
      "https://us02web.zoom.us/j/123456789?pwd=x",
      "https://zoom.us/s/123456789",
      "https://acme.zoom.us/w/123456789?tk=abc",
      "https://app.zoom.us/wc/123456789",
      "https://app.zoom.us/wc/123456789/join",
      "https://app.zoom.us/wc/join/123456789",
      "zoommtg://zoom.us/join?confno=123456789",
    ];
    for (const url of urls) {
      expect(meetingUrlKey(url)).toBe("zoom:123456789");
    }
    expect(meetingUrlKey("https://zoom.us/j/987654321")).toBe("zoom:987654321");
  });

  it("keys Teams links by the meetup-join thread", () => {
    const key = "teams:19:meeting_njq1ztk2@thread.v2";
    expect(meetingUrlKey(TEAMS_URL)).toBe(key);
    expect(
      meetingUrlKey(
        `https://teams.microsoft.com/v2/#/l/meetup-join/${TEAMS_THREAD}/0`
      )
    ).toBe(key);
    expect(
      meetingUrlKey(
        `https://teams.microsoft.com/_#/l/meetup-join/19:meeting_NjQ1ZTk2@thread.v2/0`
      )
    ).toBe(key);
  });

  it("treats a Teams link without meetup-join as unknown", () => {
    expect(meetingUrlKey("https://teams.microsoft.com/v2/")).toBeNull();
    expect(
      meetingUrlKey("https://teams.microsoft.com/v2/#/calendarv2")
    ).toBeNull();
  });

  it("keeps the query for other links and strips www", () => {
    const webexA = "https://acme.webex.com/acme/j.php?MTID=m1234abcd";
    const webexB = "https://acme.webex.com/acme/j.php?MTID=m5678efgh";
    expect(meetingUrlKey(webexA)).toBe(
      "acme.webex.com/acme/j.php?MTID=m1234abcd"
    );
    expect(meetingUrlKey(webexA)).not.toBe(meetingUrlKey(webexB));
    expect(meetingUrlKey("https://WWW.Example.com/Room/")).toBe(
      "example.com/room"
    );
  });

  it("returns null for empty or unparseable values", () => {
    expect(meetingUrlKey(null)).toBeNull();
    expect(meetingUrlKey("   ")).toBeNull();
    expect(meetingUrlKey("http://")).toBeNull();
  });
});

describe("meetingUrlsConflict", () => {
  it("conflicts when both links are different IDs from one provider", () => {
    expect(meetingUrlsConflict(MEET_URL, OTHER_MEET_URL)).toBe(true);
    expect(
      meetingUrlsConflict(
        "https://zoom.us/j/123456789",
        "https://us02web.zoom.us/j/987654321"
      )
    ).toBe(true);
    expect(
      meetingUrlsConflict(
        TEAMS_URL,
        "https://teams.microsoft.com/l/meetup-join/19%3ameeting_OTHER%40thread.v2/0"
      )
    ).toBe(true);
  });

  it("does not conflict across providers or on generic links", () => {
    // Event has an auto-added Meet link, the call runs on Zoom.
    expect(
      meetingUrlsConflict("https://us02web.zoom.us/j/123456789", MEET_URL)
    ).toBe(false);
    expect(meetingUrlsConflict(TEAMS_URL, MEET_URL)).toBe(false);
    // Zoom personal link has no meeting ID.
    expect(
      meetingUrlsConflict(
        "https://acme.zoom.us/j/123456789",
        "https://acme.zoom.us/my/jdoe"
      )
    ).toBe(false);
    expect(
      meetingUrlsConflict(
        "https://acme.webex.com/acme/j.php?MTID=m1234abcd",
        "https://acme.webex.com/acme/j.php?MTID=m5678efgh"
      )
    ).toBe(false);
  });

  it("does not conflict on the same meeting or unknown links", () => {
    expect(
      meetingUrlsConflict(
        "https://app.zoom.us/wc/123456789/join",
        "https://us02web.zoom.us/j/123456789?pwd=x"
      )
    ).toBe(false);
    expect(
      meetingUrlsConflict(
        "https://meet.google.com/_meet/abc-defg-hij",
        "https://meet.google.com/abc-defg-hij?authuser=0"
      )
    ).toBe(false);
    expect(
      meetingUrlsConflict("https://teams.microsoft.com/v2/", TEAMS_URL)
    ).toBe(false);
    expect(meetingUrlsConflict(MEET_URL, null)).toBe(false);
    expect(meetingUrlsConflict(null, MEET_URL)).toBe(false);
  });
});

describe("title helpers", () => {
  it("flags placeholder titles as generic", () => {
    const titles = [
      "Meeting",
      "Current meeting",
      "Zoom meeting",
      "Zoom",
      "Google Meet",
      "Meet",
      "Microsoft Teams",
      "Teams meeting",
      "Webex",
      "Slack Huddle",
      "Huddle",
      "Call",
      "",
    ];
    for (const title of titles) {
      expect(isGenericMeetingTitle(normalizeMeetingMatchText(title))).toBe(
        true
      );
    }
    expect(isGenericMeetingTitle("weekly sync")).toBe(false);
  });

  it("fuzzy matches whole words only, with a minimum length", () => {
    expect(
      isFuzzyMeetingTitleMatch("weekly sync with acme", "weekly sync")
    ).toBe(true);
    expect(isFuzzyMeetingTitleMatch("design review", "sign")).toBe(false);
    expect(isFuzzyMeetingTitleMatch("redesign review", "design")).toBe(false);
    expect(isFuzzyMeetingTitleMatch("standup notes", "stand")).toBe(false);
    expect(isFuzzyMeetingTitleMatch("1 1 with sam", "1 1")).toBe(false);
    expect(isFuzzyMeetingTitleMatch("acme meeting", "meeting")).toBe(false);
  });
});

describe("time helpers", () => {
  // The gateway never returns ended events; this grace is defensive only.
  it("still accepts an event that ended within the last 15 minutes", () => {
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

  it("treats all-day events as not around now", () => {
    expect(isAllDayEvent(allDayEvent("timestamps"))).toBe(true);
    expect(
      isAllDayEvent(
        event("dates", { startTime: "2026-11-26", endTime: "2026-11-27" })
      )
    ).toBe(true);
    expect(isAllDayEvent(event("timed"))).toBe(false);
    expect(isEventAroundNow(allDayEvent("timestamps"), NOW)).toBe(false);
  });
});

describe("findMatchingCalendarEvent", () => {
  describe("title matching", () => {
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
          event("later", {
            title: "Weekly sync with Acme",
            startOffsetMs: DAY,
          }),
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

    it("does not fuzzy match a partial word", () => {
      const match = findMatchingCalendarEvent({
        title: "Design",
        events: [event("now", { title: "Redesign kickoff" })],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("skips title matching for a placeholder call title", () => {
      for (const title of [
        "Meeting",
        "Current meeting",
        "Zoom meeting",
        "Google Meet",
        "Microsoft Teams",
        "Slack Huddle",
      ]) {
        const match = findMatchingCalendarEvent({
          title,
          events: [
            event("now", { title }),
            event("fuzzy", { title: `${title} with Acme` }),
          ],
          now: NOW,
        });
        expect(match).toBeNull();
      }
    });

    it("does not match a placeholder event title fuzzily", () => {
      const match = findMatchingCalendarEvent({
        title: "Acme meeting",
        events: [event("now", { title: "Meeting" })],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("does not title match events without usable times", () => {
      const match = findMatchingCalendarEvent({
        title: "Weekly sync",
        events: [event("no-times", { startTime: "", endTime: "not a date" })],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("does not title match an all-day event", () => {
      const match = findMatchingCalendarEvent({
        title: "Weekly sync",
        events: [allDayEvent("all-day")],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("rejects a title match whose link is a different meeting", () => {
      const match = findMatchingCalendarEvent({
        title: "Weekly sync",
        meetingUrl: MEET_URL,
        events: [event("other-call", { meetingUrl: OTHER_MEET_URL })],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("rejects a title match whose Zoom ID differs from the call's", () => {
      const match = findMatchingCalendarEvent({
        title: "Weekly sync",
        meetingUrl: "https://zoom.us/j/123456789",
        events: [
          event("other-zoom", { meetingUrl: "https://zoom.us/j/987654321" }),
        ],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("keeps a title match whose event has a Zoom personal link", () => {
      const match = findMatchingCalendarEvent({
        title: "Weekly sync",
        meetingUrl: "https://acme.zoom.us/j/123",
        events: [
          event("personal", { meetingUrl: "https://acme.zoom.us/my/jdoe" }),
        ],
        now: NOW,
      });
      expect(match?.id).toBe("personal");
    });

    it("keeps a title match whose event has an auto-added Meet link", () => {
      const match = findMatchingCalendarEvent({
        title: "Weekly sync",
        meetingUrl: "https://us02web.zoom.us/wc/123456789/join",
        events: [event("auto-meet", { meetingUrl: MEET_URL })],
        now: NOW,
      });
      expect(match?.id).toBe("auto-meet");
    });

    it("keeps a title match whose link is the same meeting in another form", () => {
      const match = findMatchingCalendarEvent({
        title: "Weekly sync",
        meetingUrl: "https://app.zoom.us/wc/123456789/join",
        events: [
          event("same-zoom", {
            title: "Weekly sync with Acme",
            meetingUrl: "https://us02web.zoom.us/j/123456789?pwd=x",
          }),
        ],
        now: NOW,
      });
      expect(match?.id).toBe("same-zoom");
    });

    it("keeps a title match when either link is unknown", () => {
      const noEventLink = findMatchingCalendarEvent({
        title: "Weekly sync",
        meetingUrl: MEET_URL,
        events: [event("no-link", { meetingUrl: null })],
        now: NOW,
      });
      expect(noEventLink?.id).toBe("no-link");

      const teamsTab = findMatchingCalendarEvent({
        title: "Weekly sync",
        meetingUrl: "https://teams.microsoft.com/v2/",
        events: [event("teams", { meetingUrl: TEAMS_URL })],
        now: NOW,
      });
      expect(teamsTab?.id).toBe("teams");
    });
  });

  describe("link matching", () => {
    it("picks the current occurrence of a recurring meeting", () => {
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

    it("picks the next back-to-back event over one about to end", () => {
      // A runs 14:32-15:02, B runs 15:02-15:32 on one personal link; the
      // call starts at 15:00 while A is still in progress.
      const url = "https://acme.zoom.us/j/5550001111";
      const match = findMatchingCalendarEvent({
        meetingUrl: url,
        events: [
          event("a-in-progress", {
            meetingUrl: url,
            startOffsetMs: -28 * MINUTE,
          }),
          event("b-next", { meetingUrl: url, startOffsetMs: 2 * MINUTE }),
        ],
        now: NOW,
      });
      expect(match?.id).toBe("b-next");
    });

    it("keeps the in-progress event when the next one is further away", () => {
      const url = "https://acme.zoom.us/j/5550001111";
      const match = findMatchingCalendarEvent({
        meetingUrl: url,
        events: [
          event("a-in-progress", {
            meetingUrl: url,
            startOffsetMs: -3 * MINUTE,
          }),
          event("b-next", { meetingUrl: url, startOffsetMs: 12 * MINUTE }),
        ],
        now: NOW,
      });
      expect(match?.id).toBe("a-in-progress");
    });

    it("ignores a reused personal link on tomorrow's event", () => {
      const match = findMatchingCalendarEvent({
        meetingUrl: "https://zoom.us/j/5550001111",
        events: [
          event("tomorrow", {
            meetingUrl: "https://zoom.us/j/5550001111",
            startOffsetMs: DAY,
          }),
        ],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("ignores an all-day event carrying the same link", () => {
      const match = findMatchingCalendarEvent({
        meetingUrl: MEET_URL,
        events: [allDayEvent("all-day", { meetingUrl: MEET_URL })],
        now: NOW,
      });
      expect(match).toBeNull();
    });

    it("matches URL variants of the same meeting", () => {
      const cases: Array<[string, string]> = [
        [
          "https://meet.google.com/_meet/abc-defg-hij",
          "https://meet.google.com/abc-defg-hij?authuser=0",
        ],
        [
          "https://app.zoom.us/wc/123456789/join",
          "https://us02web.zoom.us/j/123456789?pwd=x",
        ],
        [
          `https://teams.microsoft.com/v2/#/l/meetup-join/${TEAMS_THREAD}/0`,
          TEAMS_URL,
        ],
      ];
      for (const [callUrl, eventUrl] of cases) {
        const match = findMatchingCalendarEvent({
          title: "Unrelated",
          meetingUrl: callUrl,
          events: [event("variant", { title: "Other", meetingUrl: eventUrl })],
          now: NOW,
        });
        expect(match?.id).toBe("variant");
      }
    });

    it("does not match different Webex meetings on the same page", () => {
      const match = findMatchingCalendarEvent({
        meetingUrl: "https://acme.webex.com/acme/j.php?MTID=m1234abcd",
        events: [
          event("other-webex", {
            title: "Other",
            meetingUrl: "https://acme.webex.com/acme/j.php?MTID=m5678efgh",
          }),
        ],
        now: NOW,
      });
      expect(match).toBeNull();
    });
  });

  describe("event id matching", () => {
    it("still matches by event id regardless of time", () => {
      const match = findMatchingCalendarEvent({
        calendarEventId: "next-week",
        title: "Something else",
        events: [event("now"), event("next-week", { startOffsetMs: 7 * DAY })],
        now: NOW,
      });
      expect(match?.id).toBe("next-week");
    });

    it("takes an event id match as is, even with a different link", () => {
      const match = findMatchingCalendarEvent({
        calendarEventId: "reminded",
        meetingUrl: MEET_URL,
        events: [
          event("reminded", { meetingUrl: OTHER_MEET_URL }),
          event("same-link", { title: "Other", meetingUrl: MEET_URL }),
        ],
        now: NOW,
      });
      expect(match?.id).toBe("reminded");
    });

    it("keeps an event id match when the call link is unknown", () => {
      const match = findMatchingCalendarEvent({
        calendarEventId: "teams",
        meetingUrl: "https://teams.microsoft.com/v2/",
        events: [event("teams", { meetingUrl: TEAMS_URL })],
        now: NOW,
      });
      expect(match?.id).toBe("teams");
    });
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

describe("resolveRecordingMeetingUrl", () => {
  it("keeps the detected call URL over the event's URL", () => {
    expect(
      resolveRecordingMeetingUrl(MEET_URL, { meetingUrl: OTHER_MEET_URL })
    ).toBe(MEET_URL);
  });

  it("falls back to the event's URL when no call URL was detected", () => {
    expect(
      resolveRecordingMeetingUrl(null, { meetingUrl: OTHER_MEET_URL })
    ).toBe(OTHER_MEET_URL);
  });

  it("returns null when neither has a URL", () => {
    expect(resolveRecordingMeetingUrl(undefined, { meetingUrl: null })).toBe(
      null
    );
  });
});
