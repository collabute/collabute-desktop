import { describe, expect, it } from "bun:test";
import type { FlowLeaderboard, FlowLeaderboardEntry } from "@shared/flow-insights";
import {
  addDays,
  buildHeatmap,
  heatmapBand,
  initials,
  leaderboardView,
  podiumOrder,
  streakStatus,
  withShares,
  wordsThisWeek,
} from "./flow-insights";

describe("heatmapBand", () => {
  it("splits words into five shades", () => {
    expect([0, 1, 249, 250, 499, 500, 749, 750, 9000].map(heatmapBand)).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
  });
});

describe("addDays", () => {
  it("crosses DST changes and year ends by whole days", () => {
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("buildHeatmap", () => {
  it("builds Sunday-first week columns ending with today's week", () => {
    // 2027-01-02 is a Saturday.
    const grid = buildHeatmap([{ date: "2026-12-31", words: 300, apps: 2 }], "2027-01-02", 3);
    expect(grid).toHaveLength(3);
    expect(grid.map((week) => week[0].date)).toEqual(["2026-12-13", "2026-12-20", "2026-12-27"]);
    expect(grid[2][6]).toMatchObject({ date: "2027-01-02", future: false });
    expect(grid[2][4]).toEqual({ date: "2026-12-31", words: 300, apps: 2, band: 2, future: false });
  });

  it("marks the rest of the current week as future and ignores its data", () => {
    // 2026-03-09 is a Monday, the day after US DST starts.
    const grid = buildHeatmap([{ date: "2026-03-10", words: 900, apps: 1 }], "2026-03-09", 26);
    const last = grid.at(-1)!;
    expect(last[0].date).toBe("2026-03-08");
    expect(last[1]).toMatchObject({ date: "2026-03-09", future: false });
    expect(last[2]).toMatchObject({ date: "2026-03-10", future: true, words: 0, band: 0 });
    expect(grid[0][0].date).toBe(addDays("2026-03-08", -7 * 25));
    expect(new Set(grid.flat().map((cell) => cell.date)).size).toBe(26 * 7);
  });
});

describe("streakStatus", () => {
  it("is at risk until today has words", () => {
    const streak = { current: 4, longest: 4 };
    expect(streakStatus({ days: [{ date: "2026-05-01", words: 5, apps: 1 }], streak }, "2026-05-02")).toEqual({
      current: 4,
      longest: 4,
      atRisk: true,
    });
    expect(streakStatus({ days: [{ date: "2026-05-02", words: 5, apps: 1 }], streak }, "2026-05-02").atRisk).toBe(false);
    expect(streakStatus({ days: [], streak: { current: 0, longest: 7 } }, "2026-05-02")).toEqual({
      current: 0,
      longest: 7,
      atRisk: false,
    });
  });
});

describe("withShares", () => {
  it("keeps the top entries with shares of the whole list", () => {
    const shares = withShares([{ words: 50 }, { words: 30 }, { words: 20 }], 2);
    expect(shares).toEqual([
      { words: 50, share: 0.5 },
      { words: 30, share: 0.3 },
    ]);
    expect(withShares([{ words: 0 }])).toEqual([{ words: 0, share: 0 }]);
  });
});

const entry = (userId: string, rank: number | null, isMe = false): FlowLeaderboardEntry => ({
  userId,
  name: userId,
  image: null,
  words: 10,
  rank,
  isMe,
});
const board = (overrides: Partial<FlowLeaderboard>): FlowLeaderboard => ({
  period: "week",
  periodStart: null,
  members: [],
  me: null,
  hidden: false,
  ...overrides,
});

describe("leaderboardView", () => {
  it("splits the podium from the rest", () => {
    const members = ["a", "b", "c", "d"].map((id, i) => entry(id, i + 1, id === "c"));
    const view = leaderboardView(board({ members }));
    expect(view.podium.map((e) => e.userId)).toEqual(["a", "b", "c"]);
    expect(view.rest.map((e) => e.userId)).toEqual(["d"]);
    expect(view.pinned).toBeNull();
    expect(view.empty).toBeNull();
  });

  it("pins me when I'm outside the list", () => {
    const me = entry("me", 61, true);
    expect(leaderboardView(board({ members: [entry("a", 1)], me })).pinned).toBe(me);
    expect(leaderboardView(board({ members: [entry("a", 1)], me, hidden: true })).pinned).toBeNull();
  });

  it("names the empty states", () => {
    expect(leaderboardView(board({ reason: "no_org" })).empty).toBe("no_org");
    expect(leaderboardView(board({ hidden: true })).empty).toBe("hidden");
    expect(leaderboardView(board({})).empty).toBe("no_words");
  });
});

describe("podiumOrder", () => {
  it("puts first in the middle", () => {
    expect(podiumOrder(["a", "b", "c"])).toEqual([
      { entry: "b", place: 2 },
      { entry: "a", place: 1 },
      { entry: "c", place: 3 },
    ]);
    expect(podiumOrder(["a"])).toEqual([{ entry: "a", place: 1 }]);
  });
});

describe("wordsThisWeek", () => {
  it("reads the last week only when it covers today", () => {
    const weekly = [{ weekStart: "2026-12-28", words: 420, desktopWords: 420, mobileWords: 0 }];
    expect(wordsThisWeek(weekly, "2027-01-03")).toBe(420);
    expect(wordsThisWeek(weekly, "2027-01-04")).toBe(0);
    expect(wordsThisWeek([], "2027-01-04")).toBe(0);
  });
});

describe("initials", () => {
  it("takes up to two letters", () => {
    expect(initials("ana maria lopez")).toBe("AM");
    expect(initials("  ")).toBe("?");
    expect(initials(null)).toBe("?");
  });
});
