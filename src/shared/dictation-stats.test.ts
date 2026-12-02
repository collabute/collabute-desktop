import { describe, expect, it } from "bun:test";
import {
  countDictationWords,
  DICTATION_STATS_DAYS,
  dictationDayKey,
  emptyDictationStats,
  parseDictationStats,
  recordDictationStats,
  seedDictationStats,
  summarizeDictationStats,
} from "./dictation-stats";

const NOW = new Date(2026, 9, 27, 15, 0, 0);

function daysAgo(days: number): Date {
  const date = new Date(NOW);
  date.setDate(date.getDate() - days);
  return date;
}

describe("countDictationWords", () => {
  it("counts words, not punctuation", () => {
    expect(countDictationWords("Hello, world. It's me!")).toBe(4);
    expect(countDictationWords("   ")).toBe(0);
    expect(countDictationWords("سلام دنیا")).toBe(2);
  });
});

describe("dictation stats", () => {
  it("adds words and sessions to today", () => {
    let stats = emptyDictationStats();
    stats = recordDictationStats(stats, "one two three", NOW);
    stats = recordDictationStats(stats, "four five", NOW);
    expect(stats.totalWords).toBe(5);
    expect(stats.sessions).toBe(2);
    expect(stats.days[dictationDayKey(NOW)]).toBe(5);
  });

  it("ignores an empty transcript", () => {
    const stats = recordDictationStats(emptyDictationStats(), "  ", NOW);
    expect(stats).toEqual(emptyDictationStats());
  });

  it("keeps totals but drops day counts past the window", () => {
    let stats = recordDictationStats(
      emptyDictationStats(),
      "old words here",
      daysAgo(DICTATION_STATS_DAYS + 30)
    );
    stats = recordDictationStats(stats, "new", NOW);
    expect(stats.totalWords).toBe(4);
    expect(Object.keys(stats.days)).toEqual([dictationDayKey(NOW)]);
    expect(
      recordDictationStats(emptyDictationStats(), "edge", daysAgo(DICTATION_STATS_DAYS - 1))
        .days
    ).not.toEqual({});
  });

  it("sums today and the last seven days", () => {
    let stats = emptyDictationStats();
    stats = recordDictationStats(stats, "a b", NOW);
    stats = recordDictationStats(stats, "c d e", daysAgo(6));
    stats = recordDictationStats(stats, "f g h i", daysAgo(7));
    const summary = summarizeDictationStats(stats, NOW);
    expect(summary.today).toBe(2);
    expect(summary.lastSevenDays).toBe(5);
    expect(summary.allTime).toBe(9);
    expect(summary.sessions).toBe(3);
  });

  it("estimates time saved as typing time minus speaking time", () => {
    const stats = { totalWords: 600, sessions: 1, days: {} };
    // 600 / 40 = 15 min typing, 600 / 150 = 4 min speaking.
    expect(summarizeDictationStats(stats, NOW).minutesSaved).toBeCloseTo(11);
  });

  it("seeds from existing history", () => {
    const stats = seedDictationStats(
      [
        { id: "1", text: "one two", createdAt: NOW.toISOString() },
        { id: "2", text: "three", createdAt: "" },
      ],
      NOW
    );
    expect(stats.totalWords).toBe(3);
    expect(stats.sessions).toBe(2);
    expect(stats.days[dictationDayKey(NOW)]).toBe(3);
  });

  it("parses stored stats and rejects junk", () => {
    expect(parseDictationStats(null, NOW)).toBeNull();
    expect(
      parseDictationStats(
        {
          totalWords: 12.7,
          sessions: -1,
          days: { [dictationDayKey(NOW)]: 4, nonsense: 3, "2001-01-01": 9 },
        },
        NOW
      )
    ).toEqual({ totalWords: 12, sessions: 0, days: { [dictationDayKey(NOW)]: 4 } });
  });
});
