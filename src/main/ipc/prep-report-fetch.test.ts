import { describe, expect, it } from "bun:test";
import { readPrepReportResponse } from "./prep-report-fetch";

const report = {
  id: "prep-1",
  calendarEventId: "event-1",
  meetingId: "meeting-1",
  mode: "report" as const,
  imessage: "Short version",
  note: "Full note",
  subjects: [],
  createdAt: "2026-09-27T00:00:00.000Z",
};

describe("readPrepReportResponse", () => {
  it("returns a report or an explicit empty success", () => {
    expect(readPrepReportResponse(true, 200, { report })).toBe(report);
    expect(readPrepReportResponse(true, 200, { report: null })).toBeNull();
  });

  it("throws when the fetch fails so the failure is not an empty note", () => {
    expect(() => readPrepReportResponse(false, 500, { report: null })).toThrow(
      "Prep report fetch failed: 500"
    );
    expect(() => readPrepReportResponse(false, 404, {})).toThrow(
      "Prep report fetch failed: 404"
    );
  });
});
