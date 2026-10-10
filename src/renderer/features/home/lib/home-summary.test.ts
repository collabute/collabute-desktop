import { describe, expect, it } from "bun:test";
import { buildHomeSummary } from "./home-summary";

const formatTime = (date: Date) =>
  `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
const now = new Date(2026, 9, 7, 9, 40);
const next = { title: "Launch sync", startTime: new Date(2026, 9, 7, 11, 0) };

describe("buildHomeSummary", () => {
  it("leads with what needs the user, then the next meeting", () => {
    expect(
      buildHomeSummary({
        phase: "morning",
        needsYouCount: 3,
        nextMeeting: next,
        formatTime,
        now,
      })
    ).toEqual({
      turn: "Here's what moved.",
      lede: "3 things need you. Next up: Launch sync at 11:00.",
    });
  });

  it("uses one for a single item and mentions a live meeting", () => {
    expect(
      buildHomeSummary({
        phase: "afternoon",
        needsYouCount: 1,
        nextMeeting: next,
        liveMeeting: { title: "Design review" },
        formatTime,
        now,
      }).lede
    ).toBe("One thing needs you. Design review is happening now.");
  });

  it("looks ahead when nothing needs the user", () => {
    expect(
      buildHomeSummary({
        phase: "morning",
        needsYouCount: 0,
        nextMeeting: next,
        formatTime,
        now,
      })
    ).toEqual({
      turn: "Here's what's ahead.",
      lede: "Next up: Launch sync at 11:00.",
    });
  });

  it("says tomorrow when the next meeting is on the next day", () => {
    expect(
      buildHomeSummary({
        phase: "night",
        needsYouCount: 0,
        nextMeeting: {
          title: "Weekly planning",
          startTime: new Date(2026, 9, 8, 9, 30),
        },
        formatTime,
        now: new Date(2026, 9, 7, 21, 30),
      }).lede
    ).toBe("Next up: Weekly planning tomorrow at 9:30.");
  });

  it("stays quiet when there is nothing to report", () => {
    expect(
      buildHomeSummary({ phase: "night", needsYouCount: 0, formatTime, now })
        .turn
    ).toBe("All quiet tonight.");
    expect(
      buildHomeSummary({ phase: "morning", needsYouCount: 0, formatTime, now })
        .turn
    ).toBe("All quiet for now.");
  });
});
