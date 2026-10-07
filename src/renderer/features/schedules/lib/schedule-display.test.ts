import { describe, expect, it } from "bun:test";
import {
  extractRunReport,
  extractRunReportPreview,
  formatHistoryGroupLabel,
  formatScheduleTiming,
  formatTrustMode,
  getDeliveryChannels,
  getRoutineStatus,
  getRunStatusLabel,
  getRunTimestampIso,
  getScheduleHealth,
  humanizeCron,
  isManualRun,
  isScheduleRunInFlight,
  isScheduleRunStale,
  type RunLifecycle,
} from "./schedule-display";

const NOW = Date.parse("2026-09-02T16:18:00.000Z");

function run(overrides: Partial<RunLifecycle> & { status: string }): RunLifecycle {
  const createdAt = overrides.createdAt ?? "2026-09-02T16:17:00.000Z";
  return {
    startedAt: null,
    completedAt: null,
    createdAt,
    updatedAt: createdAt,
    scheduledFor: createdAt,
    ...overrides,
  };
}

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

describe("isManualRun", () => {
  it("recognises a run scheduled for the moment it was created", () => {
    expect(isManualRun({ scheduledFor: "2026-09-02T16:17:00.000Z", createdAt: "2026-09-02T16:17:02.000Z" })).toBe(true);
    expect(isManualRun({ scheduledFor: "2026-09-05T10:00:00.000Z", createdAt: "2026-09-02T16:17:00.000Z" })).toBe(false);
  });
});

describe("isScheduleRunInFlight", () => {
  it("gives a manual pending run two minutes", () => {
    expect(isScheduleRunInFlight(run({ status: "pending", createdAt: "2026-09-02T16:17:00.000Z" }), NOW)).toBe(true);
    expect(isScheduleRunInFlight(run({ status: "pending", createdAt: "2026-09-02T16:15:00.000Z" }), NOW)).toBe(false);
  });

  it("gives a scheduled pending run twenty minutes", () => {
    const scheduled = run({
      status: "pending",
      createdAt: "2026-09-02T16:08:00.000Z",
      scheduledFor: "2026-09-02T09:00:00.000Z",
    });
    expect(isScheduleRunInFlight(scheduled, NOW)).toBe(true);
    expect(
      isScheduleRunInFlight({ ...scheduled, createdAt: "2026-09-02T15:00:00.000Z", updatedAt: "2026-09-02T15:00:00.000Z" }, NOW)
    ).toBe(false);
  });

  it("ignores finished runs", () => {
    expect(
      isScheduleRunInFlight(run({ status: "completed", completedAt: "2026-09-02T16:17:30.000Z" }), NOW)
    ).toBe(false);
  });
});

describe("isScheduleRunStale", () => {
  it("flags a manual run queued two hours ago", () => {
    expect(isScheduleRunStale(run({ status: "pending", createdAt: "2026-09-02T14:27:00.000Z" }), NOW)).toBe(true);
  });

  it("does not flag a run queued a minute ago or a finished run", () => {
    expect(isScheduleRunStale(run({ status: "pending" }), NOW)).toBe(false);
    expect(isScheduleRunStale(run({ status: "completed", completedAt: "2026-09-02T16:17:30.000Z" }), NOW)).toBe(false);
  });
});

describe("getRunStatusLabel", () => {
  it("never claims delivery and names stuck states plainly", () => {
    expect(getRunStatusLabel("pending")).toBe("Queued");
    expect(getRunStatusLabel("pending", true)).toBe("Not started");
    expect(getRunStatusLabel("running")).toBe("Running");
    expect(getRunStatusLabel("running", true)).toBe("Taking longer than usual");
    expect(getRunStatusLabel("completed")).toBe("Completed");
    expect(getRunStatusLabel("failed")).toBe("Failed");
    expect(getRunStatusLabel("partial")).toBe("Partially completed");
  });
});

describe("getRunTimestampIso", () => {
  it("prefers the most final moment available", () => {
    expect(getRunTimestampIso(run({ status: "pending" }))).toBe("2026-09-02T16:17:00.000Z");
    expect(
      getRunTimestampIso(run({ status: "running", startedAt: "2026-09-02T16:17:10.000Z" }))
    ).toBe("2026-09-02T16:17:10.000Z");
    expect(
      getRunTimestampIso(
        run({ status: "completed", startedAt: "2026-09-02T16:17:10.000Z", completedAt: "2026-09-02T16:17:40.000Z" })
      )
    ).toBe("2026-09-02T16:17:40.000Z");
  });
});

describe("getDeliveryChannels", () => {
  it("lists enabled channels and defaults to Inbox", () => {
    expect(getDeliveryChannels({ inbox: true })).toEqual(["Inbox"]);
    expect(getDeliveryChannels({ inbox: true, email: true })).toEqual(["Inbox", "Email"]);
    expect(getDeliveryChannels(undefined)).toEqual(["Inbox"]);
  });
});

describe("getRoutineStatus", () => {
  it("maps the latest run to a single status card state", () => {
    expect(getRoutineStatus(null, true, NOW)).toBe("queuing");
    expect(getRoutineStatus(null, false, NOW)).toBe("empty");
    expect(getRoutineStatus(run({ status: "pending" }), false, NOW)).toBe("preparing");
    expect(getRoutineStatus(run({ status: "pending", createdAt: "2026-09-02T14:27:00.000Z" }), false, NOW)).toBe("stuck");
    expect(getRoutineStatus(run({ status: "failed", completedAt: "2026-09-02T16:17:30.000Z" }), false, NOW)).toBe("failed");
    expect(getRoutineStatus(run({ status: "completed", completedAt: "2026-09-02T16:17:30.000Z" }), false, NOW)).toBeNull();
  });
});

describe("getScheduleHealth", () => {
  it("folds stuck or failed runs into the badge for active routines only", () => {
    const stuck = run({ status: "pending", createdAt: "2026-09-02T14:27:00.000Z" });
    expect(getScheduleHealth({ status: "active" }, stuck, NOW)).toBe("attention");
    expect(getScheduleHealth({ status: "active" }, run({ status: "failed", completedAt: "2026-09-02T16:17:30.000Z" }), NOW)).toBe("attention");
    expect(getScheduleHealth({ status: "active" }, run({ status: "completed", completedAt: "2026-09-02T16:17:30.000Z" }), NOW)).toBe("active");
    expect(getScheduleHealth({ status: "paused" }, stuck, NOW)).toBe("paused");
  });
});

describe("formatScheduleTiming", () => {
  const timezone = "UTC";

  it("describes a one-shot routine before and after it runs", () => {
    const upcoming = formatScheduleTiming({
      scheduleSpec: { type: "once", runAt: "2026-09-05T10:00:00.000Z" },
      timezone,
      nextRunAt: "2026-09-05T10:00:00.000Z",
      lastRunAt: null,
      status: "active",
    });
    expect(upcoming).toMatch(/^Runs once · /);
    expect(upcoming).toContain("Sep 5");

    const done = formatScheduleTiming({
      scheduleSpec: { type: "once", runAt: "2026-09-05T10:00:00.000Z" },
      timezone,
      nextRunAt: null,
      lastRunAt: "2026-09-05T10:00:30.000Z",
      status: "completed",
    });
    expect(done).toMatch(/^Ran /);
  });

  it("appends the next run to an active recurring cadence", () => {
    const line = formatScheduleTiming({
      scheduleSpec: { type: "cron", expression: "0 9 * * 1-5" },
      timezone,
      nextRunAt: "2026-09-03T09:00:00.000Z",
      lastRunAt: null,
      status: "active",
    });
    expect(line).toContain("weekday");
    expect(line).toContain("Next ");
    expect(line).toContain("Sep 3");
  });

  it("leaves pause state to the badge", () => {
    const line = formatScheduleTiming({
      scheduleSpec: { type: "cron", expression: "0 9 * * *" },
      timezone,
      nextRunAt: "2026-09-03T09:00:00.000Z",
      lastRunAt: null,
      status: "paused",
    });
    expect(line).not.toContain("Next ");
    expect(line).not.toContain("Paused");
  });
});

describe("formatHistoryGroupLabel", () => {
  // Noon UTC keeps the calendar day stable across local timezones.
  const now = new Date("2026-09-02T12:00:00.000Z");

  it("uses Today and Yesterday before falling back to dates", () => {
    expect(formatHistoryGroupLabel("2026-09-02T12:00:00.000Z", now)).toBe("Today");
    expect(formatHistoryGroupLabel("2026-09-01T12:00:00.000Z", now)).toBe("Yesterday");
    expect(formatHistoryGroupLabel("2026-08-20T12:00:00.000Z", now)).toContain("Aug 20");
  });
});

describe("extractRunReport", () => {
  it("reads brief, report, or summary fields", () => {
    expect(extractRunReport({ brief: "Hello" })).toBe("Hello");
    expect(extractRunReport({ report: "Done" })).toBe("Done");
    expect(extractRunReport("plain")).toBe("plain");
  });
});

describe("extractRunReportPreview", () => {
  it("turns brief markdown into a plain sentence for the list row", () => {
    const brief = [
      "## Pre-meeting brief — Tuesday, September 22, 2026",
      "### Level Up Labs Programs Bi-Weekly Group Office Hours Session",
      "- **Time:** 17:00–17:45 UTC",
      "- **Attendees:** Calendar shows **1 attendee total**; no other attendee names",
    ].join("\n");

    expect(extractRunReportPreview({ brief })).toBe(
      "Pre-meeting brief — Tuesday, September 22, 2026. Level Up Labs Programs Bi-Weekly Group Office Hours Session. Time: 17:00–17:45 UTC. Attendees: Calendar shows 1 attendee total; no other attendee names"
    );
  });

  it("keeps an already plain brief unchanged", () => {
    expect(extractRunReportPreview({ report: "Scheduled routines are running again." })).toBe(
      "Scheduled routines are running again."
    );
  });
});
