import { describe, expect, it } from "bun:test";
import type {
  MeetingListItem,
  MeetingTrailResponse,
  ScheduleRun,
} from "@shared/types";
import {
  buildWeeklyReceipt,
  formatMinutes,
  formatWeekRange,
  meetingsThisWeek,
  shouldShowWeeklyReceipt,
  startOfWeek,
  weekKey,
} from "./weekly-receipt";

// Friday 9 October 2026, 15:00 local.
const FRIDAY = new Date(2026, 9, 9, 15, 0);
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute).toISOString();

function meeting(
  id: string,
  start: string | null,
  end: string | null,
  status: MeetingListItem["status"] = "COMPLETED"
): MeetingListItem {
  return {
    id,
    title: id,
    source: "desktop",
    status,
    scheduledStart: null,
    actualStart: start,
    actualEnd: end,
    createdAt: start ?? at(1, 9),
    participantCount: 3,
    taskCount: 0,
    hasTranscription: true,
    mode: "personal",
    viewerAccess: {},
  } as unknown as MeetingListItem;
}

function run(
  status: string,
  completedAt: string | null,
  scheduledFor = completedAt ?? at(5, 8)
): ScheduleRun {
  return {
    id: `${status}-${completedAt}`,
    scheduleId: "s1",
    organizationId: "o1",
    userId: "u1",
    scheduledFor,
    status,
    startedAt: null,
    completedAt,
    deadlineAt: null,
    output: null,
    steps: [],
    error: null,
    createdAt: scheduledFor,
    updatedAt: scheduledFor,
  };
}

const origin = (kind: "decision" | "follow_up", sourceId: string) => ({
  kind,
  sourceId,
  title: sourceId,
  quote: null,
  speaker: null,
  segmentId: null,
  startTime: null,
});

const trail: MeetingTrailResponse = {
  meetingId: "m1",
  decisionsAvailable: true,
  generatedAt: at(9, 12),
  threads: [
    {
      id: "d1",
      origin: origin("decision", "d1"),
      steps: [
        {
          type: "ticket",
          at: at(5, 11),
          taskId: "t1",
          provider: "LINEAR",
          key: "COL-1",
          title: "Fix redirect",
          url: null,
          status: "Todo",
          assignee: null,
        },
        {
          type: "message",
          at: at(5, 11, 5),
          channel: "slack",
          target: "#launch",
          url: null,
        },
        {
          type: "pull_request",
          at: at(6, 10),
          runId: "r1",
          number: 212,
          url: "https://github.com/acme/app/pull/212",
          state: "merged",
          mergedAt: at(6, 10),
          additions: 10,
          deletions: 2,
          changedFiles: 1,
        },
      ],
    },
    { id: "d2", origin: origin("decision", "d2"), steps: [] },
    { id: "f1", origin: origin("follow_up", "f1"), steps: [] },
  ],
  meetingSteps: [
    {
      type: "message",
      at: at(5, 12),
      channel: "link",
      target: "Private link",
      url: null,
    },
    {
      type: "message",
      at: at(5, 12),
      channel: "email",
      target: "dana@acme.com",
      url: null,
    },
  ],
};

describe("week helpers", () => {
  it("starts the week on Monday at midnight", () => {
    expect(startOfWeek(FRIDAY).toDateString()).toBe(
      new Date(2026, 9, 5).toDateString()
    );
    // Sunday belongs to the week that started six days earlier.
    expect(weekKey(new Date(2026, 9, 11, 9))).toBe("2026-10-05");
    expect(weekKey(new Date(2026, 9, 12, 9))).toBe("2026-10-12");
  });

  it("formats the range, across months too", () => {
    expect(formatWeekRange(FRIDAY)).toBe("Oct 5–9");
    expect(formatWeekRange(new Date(2026, 9, 2, 12))).toBe("Sep 28 – Oct 2");
  });

  it("formats minutes plainly", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(275)).toBe("4h 35m");
  });
});

describe("shouldShowWeeklyReceipt", () => {
  it("shows on Fridays only, unless previewing", () => {
    expect(shouldShowWeeklyReceipt({ now: FRIDAY, dismissedWeek: null })).toBe(
      true
    );
    const thursday = new Date(2026, 9, 8, 15);
    expect(
      shouldShowWeeklyReceipt({ now: thursday, dismissedWeek: null })
    ).toBe(false);
    expect(
      shouldShowWeeklyReceipt({
        now: thursday,
        dismissedWeek: null,
        preview: true,
      })
    ).toBe(true);
  });

  it("stays hidden for the rest of a dismissed week, and returns the next", () => {
    expect(
      shouldShowWeeklyReceipt({ now: FRIDAY, dismissedWeek: "2026-10-05" })
    ).toBe(false);
    expect(
      shouldShowWeeklyReceipt({
        now: new Date(2026, 9, 16, 10),
        dismissedWeek: "2026-10-05",
      })
    ).toBe(true);
  });
});

describe("buildWeeklyReceipt", () => {
  const meetings = [
    meeting("m1", at(5, 9), at(5, 9, 45)),
    meeting("m2", at(7, 14), at(7, 16, 30)),
    meeting("last-week", at(2, 9), at(2, 10)),
    meeting("failed", at(6, 9), at(6, 10), "FAILED"),
    meeting("live", at(9, 14, 30), null, "IN_PROGRESS"),
    meeting("stuck", at(8, 9), at(9, 9)),
  ];

  it("keeps only recordings from this week", () => {
    expect(meetingsThisWeek(meetings, FRIDAY).map((m) => m.id)).toEqual([
      "m1",
      "m2",
      "stuck",
    ]);
  });

  it("counts real things and caps runaway recordings", () => {
    const receipt = buildWeeklyReceipt({
      now: FRIDAY,
      meetings,
      trails: [trail, null],
      runs: [
        run("completed", at(6, 8)),
        run("partial", at(8, 8)),
        run("failed", at(7, 8)),
        run("completed", at(1, 8)),
      ],
    });

    expect(receipt.lines).toEqual([
      { id: "meetings", label: "Meetings captured", count: 3 },
      { id: "decisions", label: "Decisions logged", count: 2 },
      { id: "tickets", label: "Ticket created", count: 1 },
      { id: "followUps", label: "Follow-ups sent", count: 2 },
      { id: "pullRequests", label: "Pull request merged", count: 1 },
      { id: "routines", label: "Routines run", count: 2 },
    ]);
    // 45 + 150 + an 8-hour cap on the 24-hour "stuck" recording.
    expect(receipt.recordedMinutes).toBe(45 + 150 + 480);
    expect(receipt.weekKey).toBe("2026-10-05");
    expect(receipt.hasActivity).toBe(true);
  });

  it("leaves out lines with nothing to count, and has no activity when empty", () => {
    const receipt = buildWeeklyReceipt({
      now: FRIDAY,
      meetings: [meeting("last-week", at(2, 9), at(2, 10))],
      trails: [],
      runs: [],
    });
    expect(receipt.lines).toEqual([
      { id: "meetings", label: "Meetings captured", count: 0 },
    ]);
    expect(receipt.recordedMinutes).toBe(0);
    expect(receipt.hasActivity).toBe(false);
  });
});
