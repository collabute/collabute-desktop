import { describe, expect, it } from "bun:test";
import {
  filenameFromContentDisposition,
  isTeamUsageRange,
  parseTeamUsage,
  teamUsageCsvColumns,
  teamUsageSearch,
  withUtf8Bom,
} from "./flow-team-usage";

describe("parseTeamUsage", () => {
  it("reads a full response", () => {
    const usage = parseTeamUsage({
      range: "7d",
      from: "2026-10-01",
      to: "2026-10-07",
      totals: { words: 900, takes: 30, activeUsers: 3, members: 4 },
      change: { words: -12.5, activeUsers: 50 },
      wordsByWeek: [{ weekStart: "2026-09-28", words: 900, desktopWords: 700, mobileWords: 200 }],
      activeUsers: {
        daily: [{ date: "2026-10-01", users: 2 }],
        weekly: [{ weekStart: "2026-09-28", users: 3 }],
        monthly: [{ month: "2026-10", users: 3 }],
      },
      topApps: [{ app: "Slack", words: 600, share: 66.7 }],
      distinctApps: 4,
      members: [
        {
          userId: "u1",
          name: "Ada",
          email: "ada@example.com",
          image: null,
          role: "owner",
          words: 900,
          takes: 30,
          lastActive: "2026-10-06",
        },
      ],
    });
    expect(usage).toEqual({
      range: "7d",
      from: "2026-10-01",
      to: "2026-10-07",
      totals: { words: 900, takes: 30, activeUsers: 3, members: 4 },
      change: { words: -12.5, activeUsers: 50 },
      wordsByWeek: [{ weekStart: "2026-09-28", words: 900, desktopWords: 700, mobileWords: 200 }],
      activeUsers: {
        daily: [{ date: "2026-10-01", users: 2 }],
        weekly: [{ weekStart: "2026-09-28", users: 3 }],
        monthly: [{ month: "2026-10", users: 3 }],
      },
      topApps: [{ app: "Slack", words: 600, share: 66.7 }],
      distinctApps: 4,
      members: [
        {
          userId: "u1",
          name: "Ada",
          email: "ada@example.com",
          image: null,
          role: "owner",
          words: 900,
          takes: 30,
          lastActive: "2026-10-06",
        },
      ],
    });
  });

  it("tolerates missing and malformed fields", () => {
    const usage = parseTeamUsage({
      range: "1y",
      totals: { words: "120", takes: -4 },
      change: { words: "5", activeUsers: Number.NaN },
      wordsByWeek: [
        { weekStart: "2026-09-28", words: 100, mobileWords: 400 },
        { weekStart: "bad", words: 5 },
        "nope",
      ],
      activeUsers: { daily: [{ date: "2026-10-01" }], monthly: [{ month: "2026-10-01", users: 1 }] },
      topApps: [{ app: " ", words: 1 }, { app: "Mail", words: 3, share: 140 }],
      members: [{ name: "No id" }, { userId: "u2" }],
      reason: "no_org",
    });
    expect(usage).toEqual({
      range: "30d",
      from: null,
      to: null,
      totals: { words: 120, takes: 0, activeUsers: 0, members: 0 },
      change: { words: null, activeUsers: null },
      wordsByWeek: [{ weekStart: "2026-09-28", words: 100, desktopWords: 0, mobileWords: 100 }],
      activeUsers: { daily: [{ date: "2026-10-01", users: 0 }], weekly: [], monthly: [] },
      topApps: [{ app: "Mail", words: 3, share: 100 }],
      distinctApps: 0,
      members: [
        { userId: "u2", name: null, email: null, image: null, role: "member", words: 0, takes: 0, lastActive: null },
      ],
      reason: "no_org",
    });
  });

  it("derives desktop words when they're missing", () => {
    expect(parseTeamUsage({ wordsByWeek: [{ weekStart: "2026-09-28", words: 10, mobileWords: 4 }] })?.wordsByWeek).toEqual([
      { weekStart: "2026-09-28", words: 10, desktopWords: 6, mobileWords: 4 },
    ]);
  });

  it("rejects non-objects", () => {
    expect(parseTeamUsage(null)).toBeNull();
    expect(parseTeamUsage("x")).toBeNull();
    expect(parseTeamUsage([])).toBeNull();
  });
});

describe("teamUsageCsvColumns", () => {
  it("keeps the gateway's order and drops unknown or repeated columns", () => {
    expect(teamUsageCsvColumns(["takes", "user", "nope", "user", 3])).toBe("user,takes");
    expect(teamUsageCsvColumns(["user", "email", "app", "words", "takes"])).toBe("user,email,app,words,takes");
  });

  it("is null when nothing is picked", () => {
    expect(teamUsageCsvColumns([])).toBeNull();
    expect(teamUsageCsvColumns(["nope"])).toBeNull();
  });
});

describe("teamUsageSearch", () => {
  it("builds the query", () => {
    expect(teamUsageSearch({ range: "7d", app: "Google Chrome" })).toBe("range=7d&app=Google+Chrome");
    expect(teamUsageSearch({ range: "all", app: null }, "user,words")).toBe("range=all&columns=user%2Cwords");
  });

  it("falls back to 30 days and drops a bad app", () => {
    expect(teamUsageSearch({ range: "1y", app: "x".repeat(101) })).toBe("range=30d");
    expect(teamUsageSearch(undefined)).toBe("range=30d");
    expect(teamUsageSearch({ range: "90d", app: "  " })).toBe("range=90d");
  });

  it("knows the ranges", () => {
    expect(isTeamUsageRange("90d")).toBe(true);
    expect(isTeamUsageRange("1y")).toBe(false);
  });
});

describe("filenameFromContentDisposition", () => {
  it("reads a quoted or bare filename", () => {
    expect(filenameFromContentDisposition('attachment; filename="flow-usage-acme-2026-10-01-2026-10-07.csv"')).toBe(
      "flow-usage-acme-2026-10-01-2026-10-07.csv"
    );
    expect(filenameFromContentDisposition("attachment; filename=usage.csv")).toBe("usage.csv");
    expect(filenameFromContentDisposition('attachment; filename="a \\"b\\".csv"')).toBe('a "b".csv');
  });

  it("prefers RFC 5987 filename*", () => {
    expect(
      filenameFromContentDisposition("attachment; filename=\"fallback.csv\"; filename*=UTF-8''%D9%85%D8%B5%D8%B1%D9%81.csv")
    ).toBe("مصرف.csv");
    expect(filenameFromContentDisposition("attachment; filename*=utf-8'en'usage%20report.csv")).toBe("usage report.csv");
  });

  it("falls back on bad encodings and missing headers", () => {
    expect(filenameFromContentDisposition("attachment; filename*=UTF-8''%E0%A4%A; filename=ok.csv")).toBe("ok.csv");
    expect(filenameFromContentDisposition(null)).toBe("flow-usage.csv");
    expect(filenameFromContentDisposition("attachment")).toBe("flow-usage.csv");
  });

  it("strips path parts and leading dots", () => {
    expect(filenameFromContentDisposition('attachment; filename="../../etc/passwd"')).toBe("etcpasswd");
    expect(filenameFromContentDisposition('attachment; filename=".."')).toBe("flow-usage.csv");
  });
});

describe("withUtf8Bom", () => {
  const collect = async (chunks: number[][]) => {
    async function* source() {
      for (const chunk of chunks) yield new Uint8Array(chunk);
    }
    const out: number[] = [];
    for await (const chunk of withUtf8Bom(source())) out.push(...chunk);
    return out;
  };

  it("adds a BOM before the CSV", async () => {
    expect(await collect([[0x44, 0x61], [0x74, 0x65]])).toEqual([0xef, 0xbb, 0xbf, 0x44, 0x61, 0x74, 0x65]);
  });

  it("keeps a BOM that's already there, even split across chunks", async () => {
    expect(await collect([[0xef], [0xbb, 0xbf, 0x44]])).toEqual([0xef, 0xbb, 0xbf, 0x44]);
  });

  it("writes just a BOM for an empty or tiny body", async () => {
    expect(await collect([])).toEqual([0xef, 0xbb, 0xbf]);
    expect(await collect([[0x41]])).toEqual([0xef, 0xbb, 0xbf, 0x41]);
  });
});
