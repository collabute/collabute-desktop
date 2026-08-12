import { describe, expect, it } from "bun:test";
import {
  extractRunReport,
  formatTrustMode,
  humanizeCron,
} from "./schedule-display";

describe("humanizeCron", () => {
  it("describes weekday and weekly cadences", () => {
    expect(humanizeCron("0 8 * * 1-5")).toContain("weekday");
    expect(humanizeCron("0 9 * * 1")).toContain("Monday");
    expect(humanizeCron("0 16 * * 5")).toContain("Friday");
    expect(humanizeCron("0 10 * * 2,4")).toContain("Tuesday");
    expect(humanizeCron("0 10 * * 2,4")).toContain("Thursday");
  });

  it("describes daily and monthly cadences", () => {
    expect(humanizeCron("0 9 * * *")).toContain("Every day");
    expect(humanizeCron("0 9 1 * *")).toContain("1st");
  });

  it("falls back for expressions it cannot read", () => {
    expect(humanizeCron("*/15 * * * *")).toBe("*/15 * * * *");
  });
});

describe("formatTrustMode", () => {
  it("uses product copy instead of snake_case", () => {
    expect(formatTrustMode("confirm_preview")).toBe("I'll draft, you approve");
    expect(formatTrustMode("ask_first")).toBe("I'll ask first");
    expect(formatTrustMode("auto_execute")).toBe("Runs automatically");
  });
});

describe("extractRunReport", () => {
  it("reads brief, report, or summary fields", () => {
    expect(extractRunReport({ brief: "Hello" })).toBe("Hello");
    expect(extractRunReport({ report: "Done" })).toBe("Done");
    expect(extractRunReport("plain")).toBe("plain");
  });
});
