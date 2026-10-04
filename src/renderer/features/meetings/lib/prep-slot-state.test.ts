import { describe, expect, it } from "bun:test";
import type { MeetingPrepReport } from "@shared/types";
import { resolvePrepSlotState, type PrepSlotInput } from "./prep-slot-state";

const NOW = Date.parse("2026-09-27T10:00:00.000Z");
const MINUTE_MS = 60 * 1000;

const report: MeetingPrepReport = {
  id: "prep-1",
  calendarEventId: "event-1",
  meetingId: "meeting-1",
  mode: "question",
  imessage: "What do you want from this call?",
  note: "",
  subjects: [],
  createdAt: "2026-09-27T09:50:00.000Z",
};

function input(overrides: Partial<PrepSlotInput> = {}): PrepSlotInput {
  return {
    report: null,
    isLoading: false,
    isPreparing: false,
    prepareError: null,
    calendarEventId: "event-1",
    isUpcoming: true,
    startAt: new Date(NOW + 60 * MINUTE_MS).toISOString(),
    now: NOW,
    ...overrides,
  };
}

describe("resolvePrepSlotState", () => {
  it("shows a report whenever one exists, even after the meeting", () => {
    expect(resolvePrepSlotState(input({ report, isUpcoming: false }))).toEqual({
      kind: "ready",
      report,
    });
  });

  it("stays hidden while loading, after the meeting, or without a calendar event", () => {
    expect(resolvePrepSlotState(input({ isLoading: true })).kind).toBe("hidden");
    expect(resolvePrepSlotState(input({ isUpcoming: false })).kind).toBe("hidden");
    expect(resolvePrepSlotState(input({ calendarEventId: null })).kind).toBe(
      "hidden"
    );
  });

  it("says prep is scheduled while the meeting is more than 15 minutes out", () => {
    expect(
      resolvePrepSlotState(
        input({ startAt: new Date(NOW + 16 * MINUTE_MS).toISOString() })
      )
    ).toEqual({ kind: "scheduled", calendarEventId: "event-1" });
  });

  it("says prep is not ready inside the 15-minute window or without a start time", () => {
    expect(
      resolvePrepSlotState(
        input({ startAt: new Date(NOW + 15 * MINUTE_MS).toISOString() })
      ).kind
    ).toBe("not-ready");
    expect(resolvePrepSlotState(input({ startAt: null })).kind).toBe(
      "not-ready"
    );
  });

  it("prefers generating over a previous error", () => {
    expect(
      resolvePrepSlotState(input({ isPreparing: true, prepareError: "Boom" }))
        .kind
    ).toBe("generating");
  });

  it("surfaces the prepare error with the event to retry", () => {
    expect(resolvePrepSlotState(input({ prepareError: "Try again." }))).toEqual({
      kind: "failed",
      calendarEventId: "event-1",
      message: "Try again.",
    });
  });
});
