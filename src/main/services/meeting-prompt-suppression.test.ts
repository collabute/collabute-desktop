import { describe, expect, it } from "bun:test";
import {
  isSameMeetingPrompt,
  MEETING_PROMPT_DISMISS_TTL_MS,
  MEETING_PROMPT_END_GRACE_MS,
  MEETING_PROMPT_RATE_LIMIT_MS,
  MeetingPromptSuppression,
  meetingPromptIdentities,
  normalizeMeetingPromptTitle,
  parseMeetingPromptDismissInput,
} from "./meeting-prompt-suppression";

const MINUTE = 60 * 1000;

function clock(start = 1_000_000) {
  let now = start;
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

// What the detector emits for one Google Meet call in a Chromium browser as
// its title and URL churn.
const meetPlain = {
  eventId: "detected:https://meet.google.com/iwj-ituh-hsm?pli=1&authuser=3",
  detectionId: "https://meet.google.com/iwj-ituh-hsm?pli=1&authuser=3",
  title: "Meet – iwj-ituh-hsm",
  meetingUrl: "https://meet.google.com/iwj-ituh-hsm?pli=1&authuser=3",
  sourceApp: "Helium",
};
const meetRecordingTitle = {
  eventId: "detected:helium::iwj-ituh-hsm",
  detectionId: "helium::iwj-ituh-hsm",
  title: "Meet – iwj-ituh-hsm - Camera and microphone recording",
  meetingUrl: null,
  sourceApp: "Helium",
};
const meetOtherParams = {
  eventId: "detected:https://meet.google.com/iwj-ituh-hsm?authuser=0",
  detectionId: "https://meet.google.com/iwj-ituh-hsm?authuser=0",
  title: "Meet – iwj-ituh-hsm",
  meetingUrl: "https://meet.google.com/iwj-ituh-hsm?authuser=0#x",
  sourceApp: "Helium",
};
const otherMeet = {
  eventId: "detected:https://meet.google.com/abc-defg-hij",
  detectionId: "https://meet.google.com/abc-defg-hij",
  title: "Meet – abc-defg-hij",
  meetingUrl: "https://meet.google.com/abc-defg-hij",
  sourceApp: "Helium",
};

describe("normalizeMeetingPromptTitle", () => {
  it("strips recording suffixes, browser and product names", () => {
    expect(
      normalizeMeetingPromptTitle(
        "Weekly sync - Camera and microphone recording"
      )
    ).toBe("weekly sync");
    expect(
      normalizeMeetingPromptTitle("Weekly sync - Microphone recording")
    ).toBe("weekly sync");
    expect(
      normalizeMeetingPromptTitle(
        "(2) Weekly sync - Google Meet - Google Chrome"
      )
    ).toBe("weekly sync");
    expect(normalizeMeetingPromptTitle("Meet – iwj-ituh-hsm")).toBe(
      "iwj-ituh-hsm"
    );
    expect(
      normalizeMeetingPromptTitle(
        "Meet – iwj-ituh-hsm - Camera and microphone recording"
      )
    ).toBe("iwj-ituh-hsm");
    expect(normalizeMeetingPromptTitle("Weekly  Sync – Meet")).toBe(
      "weekly sync"
    );
  });

  it("drops placeholder titles", () => {
    expect(normalizeMeetingPromptTitle("Current meeting")).toBeNull();
    expect(normalizeMeetingPromptTitle("Meeting")).toBeNull();
    expect(normalizeMeetingPromptTitle("")).toBeNull();
  });
});

describe("meetingPromptIdentities", () => {
  it("reduces meeting URLs to their meeting id", () => {
    expect(meetingPromptIdentities(meetPlain)).toContain("code:iwj-ituh-hsm");
    expect(meetingPromptIdentities(meetPlain)).toContain(
      "url:https://meet.google.com/iwj-ituh-hsm"
    );
    expect(
      meetingPromptIdentities({
        meetingUrl: "https://us02web.zoom.us/j/81234567890?pwd=abc",
      })
    ).toContain("zoom:81234567890");
    expect(
      meetingPromptIdentities({
        meetingUrl: "https://app.zoom.us/wc/81234567890/join?fromPWA=1",
      })
    ).toContain("zoom:81234567890");
    expect(
      meetingPromptIdentities({
        meetingUrl:
          "https://teams.microsoft.com/l/meetup-join/19%3ameeting_ABC%40thread.v2/0?context=%7b%7d",
      })
    ).toContain("teams:19:meeting_abc@thread.v2");
  });

  it("keeps calendar event ids and detection ids", () => {
    expect(meetingPromptIdentities({ eventId: "evt_1" })).toEqual([
      "event:evt_1",
    ]);
    expect(meetingPromptIdentities({ eventId: "detected:zoom.us::x" })).toEqual(
      ["detection:zoom.us::x"]
    );
  });

  it("matches title flapping and URL query variations as one meeting", () => {
    expect(isSameMeetingPrompt(meetPlain, meetRecordingTitle)).toBe(true);
    expect(isSameMeetingPrompt(meetPlain, meetOtherParams)).toBe(true);
    expect(isSameMeetingPrompt(meetPlain, otherMeet)).toBe(false);
    expect(
      isSameMeetingPrompt(
        { sourceApp: "Google Chrome", title: "Design review - Google Meet" },
        {
          sourceApp: "Google Chrome",
          title: "Design review - Google Meet - Microphone recording",
        }
      )
    ).toBe(true);
  });
});

describe("MeetingPromptSuppression", () => {
  it("rate-limits the same meeting across new detection ids", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });

    expect(suppression.evaluate(meetPlain)).toEqual({ allowed: true });
    suppression.markShown(meetPlain);

    time.advance(5_000);
    expect(suppression.evaluate(meetRecordingTitle)).toEqual({
      allowed: false,
      reason: "rate-limited",
    });
    expect(suppression.evaluate(meetOtherParams).allowed).toBe(false);
    expect(suppression.evaluate(otherMeet)).toEqual({ allowed: true });

    time.advance(MEETING_PROMPT_RATE_LIMIT_MS);
    expect(suppression.evaluate(meetRecordingTitle)).toEqual({
      allowed: true,
    });
  });

  it("undoes a reserved prompt that never showed", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    const release = suppression.markShown(meetPlain);
    expect(suppression.evaluate(meetPlain).allowed).toBe(false);
    release();
    expect(suppression.evaluate(meetPlain).allowed).toBe(true);
  });

  it("keeps a dismissal across new detection ids for the meeting", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.markShown(meetPlain);
    suppression.dismiss(meetPlain);

    // Well past the rate limit (and under the TTL), the call keeps churning
    // ids: still no prompt.
    for (let i = 0; i < 11; i += 1) {
      time.advance(15 * MINUTE);
      const next = i % 2 === 0 ? meetRecordingTitle : meetOtherParams;
      expect(suppression.evaluate(next)).toEqual({
        allowed: false,
        reason: "dismissed",
      });
    }
    expect(suppression.evaluate(otherMeet)).toEqual({ allowed: true });
  });

  it("matches a dismissal by calendar event id", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss({ eventId: "evt_42", title: "Weekly sync" });
    time.advance(30 * MINUTE);
    expect(
      suppression.evaluate({
        eventId: "evt_42",
        meetingUrl: "https://zoom.us/j/123456789",
      })
    ).toEqual({ allowed: false, reason: "dismissed" });
  });

  it("links a calendar reminder and a detection through the meeting URL", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss({
      eventId: "evt_42",
      title: "Weekly sync",
      meetingUrl: "https://meet.google.com/iwj-ituh-hsm",
    });
    time.advance(20 * MINUTE);
    expect(suppression.evaluate(meetRecordingTitle).allowed).toBe(false);
  });

  it("clears a dismissal only after meetingEnded plus the grace", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain);

    time.advance(30 * MINUTE);
    suppression.meetingEnded({
      detectionId: meetRecordingTitle.detectionId,
      title: meetRecordingTitle.title,
      sourceApp: meetRecordingTitle.sourceApp,
    });
    expect(suppression.isDismissed(meetOtherParams)).toBe(true);

    time.advance(MEETING_PROMPT_END_GRACE_MS - 1);
    expect(suppression.isDismissed(meetOtherParams)).toBe(true);

    time.advance(1);
    expect(suppression.isDismissed(meetOtherParams)).toBe(false);
    expect(suppression.evaluate(meetOtherParams)).toEqual({ allowed: true });
  });

  it("ignores an end that flaps back within the grace", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain);
    suppression.meetingEnded(meetPlain);

    time.advance(MEETING_PROMPT_END_GRACE_MS / 2);
    // The meeting shows up again: it never really ended.
    expect(suppression.evaluate(meetRecordingTitle).allowed).toBe(false);

    time.advance(MEETING_PROMPT_END_GRACE_MS * 5);
    expect(suppression.evaluate(meetOtherParams)).toEqual({
      allowed: false,
      reason: "dismissed",
    });
  });

  it("an end for another meeting leaves the dismissal alone", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain);
    suppression.meetingEnded(otherMeet);
    time.advance(MEETING_PROMPT_END_GRACE_MS * 2);
    expect(suppression.isDismissed(meetPlain)).toBe(true);
  });

  it("expires a dismissal at the hard TTL when no end is reported", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain);

    time.advance(MEETING_PROMPT_DISMISS_TTL_MS - 1);
    expect(suppression.isDismissed(meetRecordingTitle)).toBe(true);

    time.advance(1);
    expect(suppression.isDismissed(meetRecordingTitle)).toBe(false);
    expect(suppression.evaluate(meetRecordingTitle)).toEqual({
      allowed: true,
    });
  });

  it("does nothing for inputs without any identity", () => {
    const suppression = new MeetingPromptSuppression();
    suppression.dismiss({});
    expect(suppression.evaluate({})).toEqual({ allowed: true });
    expect(suppression.evaluate({ title: "Current meeting" })).toEqual({
      allowed: true,
    });
  });
});

describe("parseMeetingPromptDismissInput", () => {
  it("reads the identity fields", () => {
    expect(
      parseMeetingPromptDismissInput({
        eventId: " evt_1 ",
        title: "Weekly sync",
        meetingUrl: null,
        sourceApp: 42,
        detectionId: "",
      })
    ).toEqual({
      eventId: "evt_1",
      title: "Weekly sync",
      meetingUrl: undefined,
      sourceApp: undefined,
      detectionId: undefined,
    });
  });

  it("returns undefined for a missing or empty payload", () => {
    expect(parseMeetingPromptDismissInput(undefined)).toBeUndefined();
    expect(parseMeetingPromptDismissInput("evt_1")).toBeUndefined();
    expect(
      parseMeetingPromptDismissInput({ title: "Meeting" })
    ).toBeUndefined();
  });
});
