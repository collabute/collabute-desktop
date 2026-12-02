import { describe, expect, it } from "bun:test";
import {
  buildPosterSpec,
  initialsOf,
  parseYearInReview2026,
  personaFor,
  summaryStats,
  YEAR_IN_REVIEW_CHAPTERS,
  yearInReviewBannerVisible,
  yearInReviewChapters,
  yearInReviewSettingsVisible,
  type YearInReviewData,
} from "./year-in-review";
import { sampleYearInReview } from "./year-in-review-sample";

const sample = sampleYearInReview(new Date(2026, 11, 2));

describe("parseYearInReview2026", () => {
  it("reads the gateway's response", () => {
    const parsed = parseYearInReview2026(sample.server)!;
    expect(parsed).toEqual(sample.server!);
  });

  it("rejects junk and other years, and fills gaps with zeros", () => {
    expect(parseYearInReview2026(null)).toBeNull();
    expect(parseYearInReview2026([])).toBeNull();
    expect(parseYearInReview2026({ year: 2025 })).toBeNull();
    const empty = parseYearInReview2026({
      year: 2026,
      meetings: { perMonth: [1, "2"] },
      talk: null,
    })!;
    expect(empty.meetings.count).toBe(0);
    expect(empty.meetings.perMonth).toEqual([
      1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    expect(empty.meetings.longest).toBeNull();
    expect(empty.talk).toBeNull();
    expect(empty.flowApps).toBeNull();
  });

  it("drops the 'other' category and bad weekdays", () => {
    const parsed = parseYearInReview2026({
      year: 2026,
      meetings: { busiestWeekday: 9, busiestHour: 10 },
      flowApps: {
        since: "2026-11-12",
        words: 900,
        apps: [{ app: "Slack", share: 0.5 }],
        categories: [
          { category: "other", share: 0.72 },
          { category: "work_message", share: 0.2 },
        ],
      },
    })!;
    expect(parsed.meetings.busiestWeekday).toBeNull();
    expect(parsed.meetings.busiestHour).toBe(10);
    expect(parsed.flowApps!.categories).toEqual([
      { category: "work_message", share: 0.2 },
    ]);
  });
});

describe("yearInReviewChapters", () => {
  it("plays every chapter for the sample user", () => {
    expect(yearInReviewChapters(sample)).toEqual([...YEAR_IN_REVIEW_CHAPTERS]);
  });

  it("gives a light user the short story", () => {
    const light: YearInReviewData = {
      server: null,
      flow: {
        words: 800,
        minutesSaved: 14,
        streak: { length: 3, start: "2026-11-01", end: "2026-11-03" },
        bestDay: { date: "2026-11-02", words: 400 },
        weekly: [800],
        days: { "2026-11-01": 200, "2026-11-02": 400, "2026-11-03": 200 },
        coverage: { start: "2026-11-01", end: "2026-11-03" },
      },
      speed: null,
    };
    expect(yearInReviewChapters(light)).toEqual([
      "opening",
      "flow",
      "streak",
      "finale",
    ]);
    expect(
      yearInReviewChapters({ server: null, flow: null, speed: null })
    ).toEqual(["opening", "finale"]);
  });

  it("applies each threshold", () => {
    const server = parseYearInReview2026({
      year: 2026,
      meetings: {
        count: 4,
        totalMinutes: 200,
        perMonth: [4],
        longest: { minutes: 60, title: "x", date: "2026-01-01" },
      },
      people: {
        top: [{ name: "A B", meetings: 1, minutes: 30 }],
        distinct: 2,
        newThisYear: 4,
      },
      talk: {
        share: 0.4,
        minutesPerMeeting: 10,
        persona: "collaborator",
        meetingsMeasured: 2,
      },
      actions: { count: 4, examples: [] },
      flowApps: {
        since: "2026-11-12",
        words: 199,
        apps: [{ app: "Slack", share: 1 }],
        categories: [],
      },
    });
    expect(yearInReviewChapters({ server, flow: null, speed: null })).toEqual([
      "opening",
      "finale",
    ]);
  });
});

describe("hours chapter", () => {
  it("needs at least an hour, in the story and on the poster", () => {
    const server = (totalMinutes: number) =>
      parseYearInReview2026({
        year: 2026,
        meetings: { count: 6, totalMinutes, perMonth: [6] },
      });
    const short = { server: server(59), flow: null, speed: null };
    expect(yearInReviewChapters(short)).not.toContain("hours");
    expect(buildPosterSpec("hours", short)).toBeNull();
    const hour = { server: server(60), flow: null, speed: null };
    expect(yearInReviewChapters(hour)).toContain("hours");
    expect(buildPosterSpec("hours", hour)!.headline.hours).toBe(1);
  });
});

describe("posters", () => {
  it("turns names into initials", () => {
    expect(initialsOf("Maya Rodriguez")).toBe("M.R.");
    expect(initialsOf("Jean-Luc de la Cruz")).toBe("J.C.");
    expect(initialsOf("priya@example.com")).toBe("P.");
    expect(initialsOf("  ")).toBe("?");
  });

  it("never carries names, meeting titles or action items", () => {
    const leaks = [
      ...sample.server!.people.top.map((person) => person.name),
      sample.server!.meetings.longest!.title,
      ...sample.server!.actions.examples.map((item) => item.title),
    ];
    for (const chapter of YEAR_IN_REVIEW_CHAPTERS) {
      const json = JSON.stringify(buildPosterSpec(chapter, sample));
      for (const leak of leaks) expect(json).not.toContain(leak);
    }
    const people = buildPosterSpec("people", sample)!;
    expect(people.stats[0]).toEqual({
      kind: "topPerson",
      initials: "M.R.",
      hours: 61,
    });
  });

  it("falls back to Flow stats for the short story", () => {
    const light: YearInReviewData = {
      server: parseYearInReview2026({
        year: 2026,
        meetings: { count: 2, totalMinutes: 120 },
        people: { distinct: 1 },
      }),
      flow: { ...sample.flow!, words: 2000, minutesSaved: 35 },
      speed: { wpm: 150, percentile: null },
    };
    const kinds = summaryStats(light).map((stat) => stat.kind);
    expect(kinds).not.toContain("hours");
    expect(kinds).not.toContain("meetings");
    expect(kinds).not.toContain("people");
    expect(kinds[0]).toBe("flowWords");
    expect(
      buildPosterSpec("finale", { server: null, flow: null, speed: null })
    ).toEqual({
      chapter: "finale",
      headline: {},
      stats: [],
      columns: 1,
    });
  });

  it("puts the sample's finale in a 2×2", () => {
    expect(summaryStats(sample).map((stat) => stat.kind)).toEqual([
      "hours",
      "people",
      "flowWords",
      "actions",
    ]);
  });
});

describe("personas and dates", () => {
  it("splits talk share at 30% and 55%", () => {
    expect(personaFor(0.29)).toBe("listener");
    expect(personaFor(0.38)).toBe("collaborator");
    expect(personaFor(0.56)).toBe("driver");
  });

  it("shows the banner through Jan 15 and Settings through Jan 31", () => {
    expect(yearInReviewBannerVisible(new Date(2027, 0, 15, 23, 59))).toBe(true);
    expect(yearInReviewBannerVisible(new Date(2027, 0, 16))).toBe(false);
    expect(yearInReviewSettingsVisible(new Date(2027, 0, 31, 23, 59))).toBe(
      true
    );
    expect(yearInReviewSettingsVisible(new Date(2027, 1, 1))).toBe(false);
  });
});
