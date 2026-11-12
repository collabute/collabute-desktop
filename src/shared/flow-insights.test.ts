import { describe, expect, it } from "bun:test";
import {
  localDateKey,
  parseFlowInsights,
  parseFlowLeaderboard,
  parseFlowPreferences,
} from "./flow-insights";

describe("parseFlowInsights", () => {
  it("reads a full response", () => {
    const insights = parseFlowInsights({
      totalWords: 5400,
      totalTakes: 80,
      totalFixes: 120,
      wpm: 142.5,
      wpmPercentile: 87,
      weekly: [{ weekStart: "2026-10-05", words: 900, desktopWords: 900, mobileWords: 0 }],
      days: [{ date: "2026-10-06", words: 300, apps: 2 }],
      streak: { current: 3, longest: 9 },
      topApps: [{ app: "Slack", words: 2000 }],
      categories: [{ category: "work_message", words: 2000 }],
    });
    expect(insights).toEqual({
      totalWords: 5400,
      totalTakes: 80,
      totalFixes: 120,
      wpm: 142.5,
      wpmPercentile: 87,
      weekly: [{ weekStart: "2026-10-05", words: 900, desktopWords: 900, mobileWords: 0 }],
      days: [{ date: "2026-10-06", words: 300, apps: 2 }],
      streak: { current: 3, longest: 9 },
      topApps: [{ app: "Slack", words: 2000 }],
      categories: [{ category: "work_message", words: 2000 }],
    });
  });

  it("tolerates missing and malformed fields", () => {
    expect(
      parseFlowInsights({
        totalWords: "12",
        wpm: null,
        days: [{ date: "nope", words: 3 }, { date: "2026-01-01" }, null],
        topApps: [{ app: "  " }, { app: "Mail", words: -4 }],
        categories: [{ category: "spam", words: 3 }, { category: "email", words: 3 }],
      })
    ).toEqual({
      totalWords: 12,
      totalTakes: 0,
      totalFixes: 0,
      wpm: null,
      wpmPercentile: null,
      weekly: [],
      days: [{ date: "2026-01-01", words: 0, apps: 0 }],
      streak: { current: 0, longest: 0 },
      topApps: [{ app: "Mail", words: 0 }],
      categories: [{ category: "email", words: 3 }],
    });
    expect(parseFlowInsights(null)).toBeNull();
    expect(parseFlowInsights("x")).toBeNull();
  });
});

describe("parseFlowLeaderboard", () => {
  it("reads members and me, dropping entries without an id", () => {
    const board = parseFlowLeaderboard({
      period: "all",
      periodStart: null,
      members: [{ userId: "a", name: "Ana", image: null, words: 10, rank: 1, isMe: false }, { name: "x" }],
      me: { userId: "me", name: "Me", words: 0, rank: null, isMe: true },
      hidden: false,
    });
    expect(board).toEqual({
      period: "all",
      periodStart: null,
      members: [{ userId: "a", name: "Ana", image: null, words: 10, rank: 1, isMe: false }],
      me: { userId: "me", name: "Me", image: null, words: 0, rank: null, isMe: true },
      hidden: false,
    });
  });

  it("keeps the no_org reason and defaults the rest", () => {
    expect(parseFlowLeaderboard({ reason: "no_org" })).toEqual({
      period: "week",
      periodStart: null,
      members: [],
      me: null,
      hidden: false,
      reason: "no_org",
    });
  });
});

describe("parseFlowPreferences", () => {
  it("needs a boolean", () => {
    expect(parseFlowPreferences({ flowLeaderboardHidden: true })).toEqual({ flowLeaderboardHidden: true });
    expect(parseFlowPreferences({ flowLeaderboardHidden: "yes" })).toBeNull();
  });
});

describe("localDateKey", () => {
  it("uses local time, padded", () => {
    expect(localDateKey(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
    expect(localDateKey(new Date(2026, 11, 31, 0, 1))).toBe("2026-12-31");
  });
});
