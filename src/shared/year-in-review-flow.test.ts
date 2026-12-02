import { describe, expect, it } from "bun:test";
import {
  bestDay,
  computeLocalFlowYear,
  dayKeyOf,
  dayNumber,
  longestStreak,
  weeklyTotals,
} from "./year-in-review-flow";

const stats = (days: Record<string, number>, totalWords?: number) => ({
  totalWords:
    totalWords ?? Object.values(days).reduce((sum, words) => sum + words, 0),
  sessions: 1,
  days,
});

describe("day math", () => {
  it("round-trips keys across month and year ends", () => {
    for (const key of [
      "2026-01-31",
      "2026-02-28",
      "2026-12-31",
      "2028-02-29",
    ]) {
      expect(dayKeyOf(dayNumber(key)!)).toBe(key);
    }
    expect(dayNumber("2026-03-01")! - dayNumber("2026-02-28")!).toBe(1);
    expect(dayNumber("nope")).toBeNull();
  });
});

describe("longestStreak", () => {
  it("is null with no days", () => {
    expect(longestStreak({})).toBeNull();
  });

  it("runs across month ends", () => {
    expect(
      longestStreak({
        "2026-01-30": 5,
        "2026-01-31": 5,
        "2026-02-01": 5,
        "2026-02-02": 5,
      })
    ).toEqual({
      length: 4,
      start: "2026-01-30",
      end: "2026-02-02",
    });
  });

  it("breaks on gaps and zero days, and keeps the earliest of equal runs", () => {
    const days = {
      "2026-03-01": 1,
      "2026-03-02": 1,
      "2026-03-03": 0,
      "2026-03-04": 1,
      "2026-03-05": 1,
      "2026-03-08": 1,
    };
    expect(longestStreak(days)).toEqual({
      length: 2,
      start: "2026-03-01",
      end: "2026-03-02",
    });
  });
});

describe("bestDay and weeklyTotals", () => {
  it("picks the biggest day", () => {
    expect(
      bestDay({ "2026-05-01": 10, "2026-05-02": 40, "2026-05-03": 40 })
    ).toEqual({
      date: "2026-05-02",
      words: 40,
    });
    expect(bestDay({})).toBeNull();
  });

  it("sums 7-day blocks with a short last block", () => {
    const days = {
      "2026-01-01": 1,
      "2026-01-07": 2,
      "2026-01-08": 4,
      "2026-01-10": 8,
    };
    expect(weeklyTotals(days, "2026-01-01", "2026-01-10")).toEqual([3, 12]);
    expect(weeklyTotals(days, "2026-01-10", "2026-01-01")).toEqual([]);
  });
});

describe("computeLocalFlowYear", () => {
  it("is null with no data at all", () => {
    expect(
      computeLocalFlowYear({ stats: null, today: "2026-12-02", year: 2026 })
    ).toBeNull();
    expect(
      computeLocalFlowYear({
        stats: stats({}),
        serverDays: [],
        serverTotal: 0,
        today: "2026-12-02",
        year: 2026,
      })
    ).toBeNull();
  });

  it("keeps only the year's days at a year boundary", () => {
    const year = computeLocalFlowYear({
      stats: stats(
        {
          "2025-12-30": 100,
          "2025-12-31": 100,
          "2026-01-01": 50,
          "2026-01-02": 50,
        },
        300
      ),
      today: "2026-01-02",
      year: 2026,
    })!;
    expect(Object.keys(year.days)).toEqual(["2026-01-01", "2026-01-02"]);
    expect(year.streak).toEqual({
      length: 2,
      start: "2026-01-01",
      end: "2026-01-02",
    });
    // The lifetime counter is larger than the year's days; nothing after 2026 to subtract.
    expect(year.words).toBe(300);
  });

  it("leaves out next year's words when viewed in January", () => {
    const year = computeLocalFlowYear({
      stats: stats(
        { "2026-12-30": 200, "2026-12-31": 300, "2027-01-01": 1000 },
        5000
      ),
      today: "2027-01-05",
      year: 2026,
    })!;
    expect(year.words).toBe(4000);
    expect(year.streak).toEqual({
      length: 2,
      start: "2026-12-30",
      end: "2026-12-31",
    });
    expect(year.coverage).toEqual({ start: "2026-12-30", end: "2026-12-31" });
    expect(year.days["2027-01-01"]).toBeUndefined();
  });

  it("fills days from the gateway and takes the larger count per day", () => {
    const year = computeLocalFlowYear({
      stats: stats({ "2026-11-20": 100 }),
      serverDays: [
        { date: "2026-11-20", words: 80 },
        { date: "2026-11-21", words: 60 },
      ],
      today: "2026-12-02",
      year: 2026,
    })!;
    expect(year.days).toEqual({ "2026-11-20": 100, "2026-11-21": 60 });
    expect(year.words).toBe(160);
    expect(year.bestDay).toEqual({ date: "2026-11-20", words: 100 });
  });

  it("falls back to the gateway total when the Mac has no stats", () => {
    const year = computeLocalFlowYear({
      stats: null,
      serverTotal: 1500,
      today: "2026-12-02",
      year: 2026,
    })!;
    expect(year.words).toBe(1500);
    expect(year.streak).toBeNull();
    expect(year.weekly).toEqual([]);
    // 1500 / 40 − 1500 / 150 = 37.5 − 10.
    expect(year.minutesSaved).toBeCloseTo(27.5);
  });

  it("builds weekly totals from the first day with words to today", () => {
    const year = computeLocalFlowYear({
      stats: stats({ "2026-11-01": 10, "2026-11-09": 5 }),
      today: "2026-11-10",
      year: 2026,
    })!;
    expect(year.weekly).toEqual([10, 5]);
  });

  it("is null before the year starts", () => {
    expect(
      computeLocalFlowYear({
        stats: stats({ "2025-06-01": 10 }),
        today: "2025-12-31",
        year: 2026,
      })
    ).toBeNull();
  });
});
