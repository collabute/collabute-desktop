import { describe, expect, it } from "bun:test";
import type { TeamUsage, TeamUsageMember } from "@shared/flow-team-usage";
import { activeUsersSeries, isTeamUsageEmpty, searchMembers, sortMembers, stackedWeeks } from "./flow-team-usage";

function member(userId: string, overrides: Partial<TeamUsageMember> = {}): TeamUsageMember {
  return { userId, name: null, email: null, image: null, role: "member", words: 0, takes: 0, lastActive: null, ...overrides };
}

describe("stackedWeeks", () => {
  it("scales desktop and mobile against the busiest week", () => {
    expect(
      stackedWeeks([
        { weekStart: "2026-09-21", words: 50, desktopWords: 25, mobileWords: 25 },
        { weekStart: "2026-09-28", words: 200, desktopWords: 150, mobileWords: 50 },
      ])
    ).toEqual([
      { weekStart: "2026-09-21", words: 50, desktopWords: 25, mobileWords: 25, desktopHeight: 12.5, mobileHeight: 12.5 },
      { weekStart: "2026-09-28", words: 200, desktopWords: 150, mobileWords: 50, desktopHeight: 75, mobileHeight: 25 },
    ]);
  });

  it("keeps the latest weeks and survives all zeros", () => {
    const weeks = ["2026-09-14", "2026-09-21", "2026-09-28"].map((weekStart) => ({
      weekStart,
      words: 0,
      desktopWords: 0,
      mobileWords: 0,
    }));
    const bars = stackedWeeks(weeks, 2);
    expect(bars.map((bar) => bar.weekStart)).toEqual(["2026-09-21", "2026-09-28"]);
    expect(bars.every((bar) => bar.desktopHeight === 0 && bar.mobileHeight === 0)).toBe(true);
  });
});

describe("activeUsersSeries", () => {
  const active: TeamUsage["activeUsers"] = {
    daily: Array.from({ length: 100 }, (_, index) => ({ date: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`, users: index })),
    weekly: [
      { weekStart: "2026-09-21", users: 2 },
      { weekStart: "2026-09-28", users: 4 },
    ],
    monthly: [{ month: "2026-09", users: 5 }],
  };

  it("uses the picked granularity", () => {
    expect(activeUsersSeries(active, "weekly")).toEqual([
      { date: "2026-09-21", users: 2, height: 50 },
      { date: "2026-09-28", users: 4, height: 100 },
    ]);
    expect(activeUsersSeries(active, "monthly")).toEqual([{ date: "2026-09-01", users: 5, height: 100 }]);
  });

  it("caps daily bars at the last 90", () => {
    const bars = activeUsersSeries(active, "daily");
    expect(bars).toHaveLength(90);
    expect(bars[0].users).toBe(10);
    expect(bars.at(-1)?.height).toBe(100);
  });
});

describe("sortMembers", () => {
  const members = [
    member("a", { words: 10, lastActive: "2026-10-01" }),
    member("b", { words: 30, lastActive: null }),
    member("c", { words: 20, lastActive: "2026-10-05" }),
    member("d", { words: 20, lastActive: "2026-10-03" }),
  ];

  it("sorts by words, keeping the given order on ties", () => {
    expect(sortMembers(members, "words").map((row) => row.userId)).toEqual(["b", "c", "d", "a"]);
    expect(sortMembers(members, "words", true).map((row) => row.userId)).toEqual(["a", "c", "d", "b"]);
  });

  it("sorts by last active with never-active members last", () => {
    expect(sortMembers(members, "lastActive").map((row) => row.userId)).toEqual(["c", "d", "a", "b"]);
    expect(sortMembers(members, "lastActive", true).map((row) => row.userId)).toEqual(["a", "d", "c", "b"]);
  });

  it("doesn't change the input", () => {
    sortMembers(members, "words");
    expect(members.map((row) => row.userId)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("searchMembers", () => {
  const members = [
    member("a", { name: "Zoë Adams", email: "zoe@acme.com" }),
    member("b", { name: null, email: "bob@acme.com" }),
    member("c", { name: "Carl", email: null }),
  ];

  it("matches name or email, ignoring case and accents", () => {
    expect(searchMembers(members, "zoe").map((row) => row.userId)).toEqual(["a"]);
    expect(searchMembers(members, "ACME").map((row) => row.userId)).toEqual(["a", "b"]);
    expect(searchMembers(members, "adams zoë").map((row) => row.userId)).toEqual(["a"]);
    expect(searchMembers(members, "carl x")).toEqual([]);
  });

  it("returns everyone for a blank query", () => {
    expect(searchMembers(members, "  ")).toHaveLength(3);
  });
});

describe("isTeamUsageEmpty", () => {
  it("is empty only without words, takes or active users", () => {
    const usage = { totals: { words: 0, takes: 0, activeUsers: 0, members: 3 } } as TeamUsage;
    expect(isTeamUsageEmpty(usage)).toBe(true);
    expect(isTeamUsageEmpty({ ...usage, totals: { ...usage.totals, takes: 1 } })).toBe(false);
  });
});
