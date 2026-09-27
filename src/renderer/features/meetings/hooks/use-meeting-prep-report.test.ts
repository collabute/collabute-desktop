import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import {
  sameMeetingPrepPlaceholder,
  visiblePrepReport,
} from "./use-meeting-prep-report";
import type { MeetingPrepReport } from "@shared/types";

const report: MeetingPrepReport = {
  id: "prep-1",
  calendarEventId: "event-1",
  meetingId: "meeting-1",
  mode: "report",
  imessage: "Short version",
  note: "Full note",
  subjects: [],
  createdAt: "2026-09-27T00:00:00.000Z",
};

describe("sameMeetingPrepPlaceholder", () => {
  it("keeps this meeting's last report and ignores another meeting", () => {
    const previousQuery = {
      queryKey: meetingKeys.prepReport("meeting-1", null),
    };

    expect(sameMeetingPrepPlaceholder("meeting-1", report, previousQuery)).toBe(
      report
    );
    expect(
      sameMeetingPrepPlaceholder("meeting-1", null, previousQuery)
    ).toBeNull();
    expect(
      sameMeetingPrepPlaceholder("meeting-2", report, previousQuery)
    ).toBeUndefined();
    expect(
      sameMeetingPrepPlaceholder("meeting-1", report, undefined)
    ).toBeUndefined();
  });
});

describe("visiblePrepReport", () => {
  it("keeps a cached report when this fetch failed and has no data", () => {
    expect(visiblePrepReport(undefined, true, [report])).toBe(report);
    expect(
      visiblePrepReport(undefined, true, [null, undefined])
    ).toBeUndefined();
  });

  it("uses an explicit empty success instead of an older report", () => {
    expect(visiblePrepReport(null, false, [report])).toBeNull();
    expect(visiblePrepReport(null, true, [report])).toBeNull();
  });
});

describe("prep report query cache", () => {
  it("keeps the last report when a later fetch fails", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const queryKey = meetingKeys.prepReport("meeting-1", "event-1");

    await client.fetchQuery({
      queryKey,
      queryFn: async () => report,
    });

    await expect(
      client.fetchQuery({
        queryKey,
        queryFn: async () => {
          throw new Error("Prep report fetch failed: 500");
        },
      })
    ).rejects.toThrow("Prep report fetch failed: 500");

    expect(client.getQueryData(queryKey)).toEqual(report);
    expect(client.getQueryState(queryKey)?.status).toBe("error");
  });

  it("stores an explicit empty success and does not store a failed fetch as null", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const emptyKey = meetingKeys.prepReport("meeting-2", null);
    const failedKey = meetingKeys.prepReport("meeting-3", null);

    await client.fetchQuery({
      queryKey: emptyKey,
      queryFn: async () => null,
    });
    expect(client.getQueryData(emptyKey)).toBeNull();
    expect(client.getQueryState(emptyKey)?.status).toBe("success");

    await expect(
      client.fetchQuery({
        queryKey: failedKey,
        queryFn: async () => {
          throw new Error("Prep report fetch failed: 500");
        },
      })
    ).rejects.toThrow();

    expect(client.getQueryData(failedKey)).toBeUndefined();
    expect(client.getQueryState(failedKey)?.status).toBe("error");
  });
});
