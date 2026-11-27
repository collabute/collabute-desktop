import { describe, expect, it } from "bun:test";
import {
  isSameMeetingPrompt,
  MEETING_PROMPT_CALENDAR_END_GRACE_MS,
  MEETING_PROMPT_WEAK_DISMISS_TTL_MS,
  meetingPromptsToDismiss,
  shouldUpdateMeetingPromptInPlace,
  MEETING_PROMPT_DISMISS_TTL_MS,
  MEETING_PROMPT_END_GRACE_MS,
  MEETING_PROMPT_RATE_LIMIT_MS,
  MEETING_PROMPT_SIGHTING_EXTEND_MS,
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

  it("drops product-only titles", () => {
    for (const title of [
      "Zoom",
      "Zoom Meeting",
      "Microsoft Teams",
      "Meet",
      "Google Meet",
      "Webex",
      "Zoom Workplace",
    ]) {
      expect(normalizeMeetingPromptTitle(title)).toBeNull();
    }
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

    expect(suppression.evaluate(meetPlain, "join")).toEqual({ allowed: true });
    suppression.markShown(meetPlain, "join");

    time.advance(5_000);
    expect(suppression.evaluate(meetRecordingTitle, "join")).toEqual({
      allowed: false,
      reason: "rate-limited",
    });
    expect(suppression.evaluate(meetOtherParams, "join").allowed).toBe(false);
    expect(suppression.evaluate(otherMeet, "join")).toEqual({ allowed: true });

    time.advance(MEETING_PROMPT_RATE_LIMIT_MS);
    expect(suppression.evaluate(meetRecordingTitle, "join")).toEqual({
      allowed: true,
    });
  });

  it("undoes a reserved prompt that never showed", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    const release = suppression.markShown(meetPlain, "join");
    expect(suppression.evaluate(meetPlain, "join").allowed).toBe(false);
    release();
    expect(suppression.evaluate(meetPlain, "join").allowed).toBe(true);
  });

  it("keeps a dismissal across new detection ids for the meeting", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.markShown(meetPlain, "join");
    suppression.dismiss(meetPlain);

    // Well past the rate limit (and under the TTL), the call keeps churning
    // ids: still no prompt.
    for (let i = 0; i < 11; i += 1) {
      time.advance(15 * MINUTE);
      const next = i % 2 === 0 ? meetRecordingTitle : meetOtherParams;
      expect(suppression.evaluate(next, "join")).toEqual({
        allowed: false,
        reason: "dismissed",
      });
    }
    expect(suppression.evaluate(otherMeet, "join")).toEqual({ allowed: true });
  });

  it("matches a dismissal by calendar event id", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss({ eventId: "evt_42", title: "Weekly sync" });
    time.advance(30 * MINUTE);
    expect(
      suppression.evaluate(
        {
          eventId: "evt_42",
          meetingUrl: "https://zoom.us/j/123456789",
        },
        "calendar"
      )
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
    expect(suppression.evaluate(meetRecordingTitle, "join").allowed).toBe(
      false
    );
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
    expect(suppression.evaluate(meetOtherParams, "join")).toEqual({
      allowed: true,
    });
  });

  it("ignores an end that flaps back within the grace", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain);
    suppression.meetingEnded(meetPlain);

    time.advance(MEETING_PROMPT_END_GRACE_MS / 2);
    // The meeting shows up again: it never really ended.
    expect(suppression.evaluate(meetRecordingTitle, "join").allowed).toBe(
      false
    );

    time.advance(MEETING_PROMPT_END_GRACE_MS * 5);
    expect(suppression.evaluate(meetOtherParams, "join")).toEqual({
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
    expect(suppression.evaluate(meetRecordingTitle, "join")).toEqual({
      allowed: true,
    });
  });

  it("does nothing for inputs without any identity", () => {
    const suppression = new MeetingPromptSuppression();
    suppression.dismiss({});
    expect(suppression.evaluate({}, "join")).toEqual({ allowed: true });
    expect(suppression.evaluate({ title: "Current meeting" }, "join")).toEqual({
      allowed: true,
    });
  });
});

describe("rate-limit slots (calendar reminder then join)", () => {
  const reminder = {
    eventId: "evt_7",
    title: "Weekly sync",
    meetingUrl: "https://meet.google.com/iwj-ituh-hsm",
  };

  it("an ignored pre-join calendar prompt doesn't block the join prompt", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });

    // T-1 reminder shows, auto-hides with no interaction.
    expect(suppression.evaluate(reminder, "calendar")).toEqual({
      allowed: true,
    });
    suppression.markShown(reminder, "calendar");

    // ~90 s later the user joins: one join prompt.
    time.advance(90_000);
    expect(suppression.evaluate(meetRecordingTitle, "join")).toEqual({
      allowed: true,
    });
    suppression.markShown(meetRecordingTitle, "join");

    // Title churn after that is still rate-limited on the join path.
    time.advance(5_000);
    expect(suppression.evaluate(meetPlain, "join")).toEqual({
      allowed: false,
      reason: "rate-limited",
    });
    // And a second calendar prompt for it is rate-limited on its own path.
    expect(suppression.evaluate(reminder, "calendar").allowed).toBe(false);
  });

  it("Not now on the calendar prompt blocks the join prompt too", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.markShown(reminder, "calendar");
    suppression.dismiss(reminder);

    time.advance(90_000);
    expect(suppression.evaluate(meetRecordingTitle, "join")).toEqual({
      allowed: false,
      reason: "dismissed",
    });
  });
});

describe("generic titles and weak identities", () => {
  const zoomWeb111 = {
    eventId: "detected:https://app.zoom.us/wc/11111111111/join",
    detectionId: "https://app.zoom.us/wc/11111111111/join",
    title: "Zoom",
    meetingUrl: "https://app.zoom.us/wc/11111111111/join",
    sourceApp: "Google Chrome",
  };
  const zoomWeb222 = {
    eventId: "detected:https://app.zoom.us/wc/22222222222/join",
    detectionId: "https://app.zoom.us/wc/22222222222/join",
    title: "Zoom",
    meetingUrl: "https://app.zoom.us/wc/22222222222/join",
    sourceApp: "Google Chrome",
  };

  it("has no title identity for product-only titles", () => {
    expect(
      meetingPromptIdentities(zoomWeb111).some((id) => id.startsWith("title:"))
    ).toBe(false);
    expect(
      meetingPromptIdentities({ sourceApp: "zoom.us", title: "Zoom Meeting" })
    ).toEqual([]);
  });

  it("uses the title identity only when nothing stronger names the meeting", () => {
    expect(
      meetingPromptIdentities({
        sourceApp: "Google Chrome",
        title: "Weekly sync",
        meetingUrl: "https://zoom.us/j/123456789",
      }).some((id) => id.startsWith("title:"))
    ).toBe(false);
    expect(
      meetingPromptIdentities({ sourceApp: "Slack", title: "Huddle with Ana" })
    ).toEqual(["title:slack::huddle with ana"]);
  });

  it("dismissing one Zoom web call doesn't block another or its reminder", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(zoomWeb111);

    time.advance(MINUTE);
    expect(suppression.evaluate(zoomWeb222, "join")).toEqual({ allowed: true });
    expect(
      suppression.evaluate(
        {
          eventId: "evt_222",
          title: "Zoom",
          meetingUrl: "https://us02web.zoom.us/j/22222222222?pwd=x",
        },
        "calendar"
      )
    ).toEqual({ allowed: true });
    // The dismissed call is still blocked, by its Zoom id.
    expect(
      suppression.evaluate(
        { meetingUrl: "https://us02web.zoom.us/j/11111111111" },
        "calendar"
      ).allowed
    ).toBe(false);
  });

  it("a weak match suppresses but doesn't absorb strong ids", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss({ detectionId: "zoom.us::zoom meeting" });

    expect(
      suppression.evaluate(
        {
          detectionId: "zoom.us::zoom meeting",
          meetingUrl: "https://zoom.us/j/333333333",
        },
        "join"
      ).allowed
    ).toBe(false);
    // The URL didn't join the dismissal.
    expect(
      suppression.evaluate(
        { meetingUrl: "https://zoom.us/j/333333333" },
        "calendar"
      )
    ).toEqual({ allowed: true });
  });

  it("a strong match absorbs the new ids", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss({ eventId: "evt_9" });
    expect(
      suppression.evaluate(
        { eventId: "evt_9", meetingUrl: "https://zoom.us/j/444444444" },
        "calendar"
      ).allowed
    ).toBe(false);
    expect(
      suppression.isDismissed({ meetingUrl: "https://zoom.us/j/444444444?x=1" })
    ).toBe(true);
  });
});

describe("dismissal expiry for never-recorded meetings", () => {
  it("expires at the calendar event end plus grace", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain, {
      scheduledEndMs: time.now() + 30 * MINUTE,
    });

    time.advance(30 * MINUTE + MEETING_PROMPT_CALENDAR_END_GRACE_MS - 1);
    expect(suppression.isDismissed(meetRecordingTitle)).toBe(true);
    time.advance(1);
    expect(suppression.isDismissed(meetRecordingTitle)).toBe(false);
  });

  it("gives an overrunning meeting the grace from the dismissal", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain, {
      scheduledEndMs: time.now() - 10 * MINUTE,
    });

    time.advance(MEETING_PROMPT_CALENDAR_END_GRACE_MS - 1);
    expect(suppression.isDismissed(meetPlain)).toBe(true);
    time.advance(1);
    expect(suppression.isDismissed(meetPlain)).toBe(false);
  });

  it("overrunning meeting still seen stays dismissed", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    // Calendar says it ends in 30 min; the call runs 90 min over.
    suppression.dismiss(meetPlain, {
      scheduledEndMs: time.now() + 30 * MINUTE,
    });

    for (let elapsed = 0; elapsed < 120 * MINUTE; elapsed += 5 * MINUTE) {
      time.advance(5 * MINUTE);
      const sighting =
        elapsed % 10 === 0 ? meetRecordingTitle : meetOtherParams;
      expect(suppression.evaluate(sighting, "join")).toEqual({
        allowed: false,
        reason: "dismissed",
      });
    }

    // Once the call is gone, no sightings: it lapses 15 min after the last.
    time.advance(MEETING_PROMPT_SIGHTING_EXTEND_MS - 1);
    expect(suppression.isDismissed(meetPlain)).toBe(true);
    time.advance(1);
    expect(suppression.isDismissed(meetPlain)).toBe(false);
  });

  it("continuous sightings never extend past 3 h after Not now", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    const dismissedAt = time.now();
    suppression.dismiss(meetPlain, {
      scheduledEndMs: time.now() + 30 * MINUTE,
    });

    while (time.now() < dismissedAt + MEETING_PROMPT_DISMISS_TTL_MS - MINUTE) {
      time.advance(MINUTE);
      expect(suppression.evaluate(meetRecordingTitle, "join").allowed).toBe(
        false
      );
    }
    time.advance(MINUTE);
    expect(suppression.evaluate(meetRecordingTitle, "join")).toEqual({
      allowed: true,
    });
  });

  it("weak sightings don't extend a dismissal", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    const huddle = { sourceApp: "Slack", title: "Huddle with Ana" };
    suppression.dismiss(huddle);

    while (
      time.now() <
      1_000_000 + MEETING_PROMPT_WEAK_DISMISS_TTL_MS - MINUTE
    ) {
      time.advance(MINUTE);
      expect(suppression.evaluate(huddle, "join").allowed).toBe(false);
    }
    time.advance(MINUTE);
    expect(suppression.evaluate(huddle, "join")).toEqual({ allowed: true });
  });

  it("keeps the 3 h cap for a far-off calendar end", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    suppression.dismiss(meetPlain, {
      scheduledEndMs: time.now() + 8 * 60 * MINUTE,
    });
    time.advance(MEETING_PROMPT_DISMISS_TTL_MS);
    expect(suppression.isDismissed(meetPlain)).toBe(false);
  });

  it("caps a dismissal known only by weak ids at 45 min", () => {
    const time = clock();
    const suppression = new MeetingPromptSuppression({ now: time.now });
    const huddle = { sourceApp: "Slack", title: "Huddle with Ana" };
    suppression.dismiss(huddle);

    time.advance(MEETING_PROMPT_WEAK_DISMISS_TTL_MS - 1);
    expect(suppression.isDismissed(huddle)).toBe(true);
    time.advance(1);
    expect(suppression.isDismissed(huddle)).toBe(false);
  });
});

describe("overlay in-place updates and dismiss targets", () => {
  it("updates in place only for the same meeting", () => {
    expect(
      shouldUpdateMeetingPromptInPlace(meetPlain, meetRecordingTitle)
    ).toBe(true);
    expect(shouldUpdateMeetingPromptInPlace(meetPlain, otherMeet)).toBe(false);
    expect(shouldUpdateMeetingPromptInPlace(null, meetPlain)).toBe(false);
  });

  it("dismisses the on-screen prompt only when it's the same meeting", () => {
    expect(meetingPromptsToDismiss(meetPlain, meetRecordingTitle)).toEqual([
      meetPlain,
      meetRecordingTitle,
    ]);
    expect(meetingPromptsToDismiss(meetPlain, otherMeet)).toEqual([meetPlain]);
    expect(meetingPromptsToDismiss(meetPlain, null)).toEqual([meetPlain]);
    expect(meetingPromptsToDismiss(undefined, otherMeet)).toEqual([otherMeet]);
    expect(meetingPromptsToDismiss(undefined, null)).toEqual([]);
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
