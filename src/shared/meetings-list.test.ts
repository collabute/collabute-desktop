import { describe, expect, it } from "bun:test";
import { createDefaultMeetingViewerAccess, type MeetingListItem } from "./types";
import {
  normalizeMeetingListResponse,
  parseMeetingsListError,
  serializeMeetingsListError,
} from "./meetings-list";

function createMeeting(overrides: Partial<MeetingListItem> = {}): MeetingListItem {
  return {
    id: "meeting-1",
    title: "Meeting",
    source: "GOOGLE_MEET",
    status: "COMPLETED",
    scheduledStart: "2026-03-09T10:00:00.000Z",
    actualStart: "2026-03-09T10:00:00.000Z",
    actualEnd: "2026-03-09T10:30:00.000Z",
    createdAt: "2026-03-09T09:55:00.000Z",
    participantCount: 1,
    taskCount: 0,
    hasTranscription: true,
    viewerAccess: createDefaultMeetingViewerAccess(),
    participantsPreview: [],
    ...overrides,
  };
}

describe("normalizeMeetingListResponse", () => {
  it("dedupes meetings by id and preserves the latest entry", () => {
    const response = normalizeMeetingListResponse({
      meetings: [
        createMeeting({ id: "dup", title: "First title" }),
        createMeeting({ id: "dup", title: "Latest title", taskCount: 3 }),
        createMeeting({ id: "unique", title: "Unique" }),
      ],
      total: 3,
      page: 2,
      limit: 50,
      totalPages: 1,
    });

    expect(response.meetings).toHaveLength(2);
    expect(response.meetings.map((meeting) => meeting.id)).toEqual([
      "dup",
      "unique",
    ]);
    expect(response.meetings[0]?.title).toBe("Latest title");
    expect(response.meetings[0]?.taskCount).toBe(3);
  });

  it("drops malformed meetings and falls back pagination fields", () => {
    const response = normalizeMeetingListResponse(
      {
        meetings: [{ title: "Missing id" }, createMeeting({ id: "valid" })],
      },
      { page: 4, limit: 25 }
    );

    expect(response.meetings.map((meeting) => meeting.id)).toEqual(["valid"]);
    expect(response.total).toBe(1);
    expect(response.page).toBe(4);
    expect(response.limit).toBe(25);
    expect(response.totalPages).toBe(1);
  });
});

describe("meetings list error serialization", () => {
  it("serializes and parses structured errors", () => {
    const message = serializeMeetingsListError(
      "OFFLINE",
      "Unable to refresh meetings while offline."
    );

    expect(
      parseMeetingsListError(new Error(message))
    ).toEqual({
      code: "OFFLINE",
      message: "Unable to refresh meetings while offline.",
    });
  });
});
