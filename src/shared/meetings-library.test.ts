import { describe, expect, it } from "bun:test";
import { buildMeetingsLibrary } from "./meetings-library";
import {
  createDefaultMeetingViewerAccess,
  type CalendarEvent,
  type MeetingListResponse,
} from "./types";

function createMeetingsResponse(): MeetingListResponse {
  return {
    meetings: [
      {
        id: "meeting-1",
        title: "Roadmap Review",
        source: "GOOGLE_MEET",
        status: "SCHEDULED",
        scheduledStart: "2026-03-10T10:00:00.000Z",
        actualStart: null,
        actualEnd: null,
        createdAt: "2026-03-09T09:00:00.000Z",
        participantCount: 2,
        taskCount: 0,
        hasTranscription: false,
        participantsPreview: [],
        viewerAccess: createDefaultMeetingViewerAccess(),
      },
    ],
    total: 1,
    page: 1,
    limit: 100,
    totalPages: 1,
  };
}

function createCalendarEvents(): CalendarEvent[] {
  return [
    {
      id: "event-1",
      title: "Roadmap Review",
      startTime: "2026-03-10T10:00:00.000Z",
      endTime: "2026-03-10T10:30:00.000Z",
      meetingUrl: "https://meet.google.com/abc-defg-hij",
      attendees: ["alice@example.com", "bob@example.com"],
    },
    {
      id: "event-2",
      title: "Design Sync",
      startTime: "2026-03-10T11:00:00.000Z",
      endTime: "2026-03-10T11:30:00.000Z",
      meetingUrl: "https://meet.google.com/xyz-zzzz-yyy",
      attendees: ["alice@example.com"],
    },
  ];
}

describe("buildMeetingsLibrary", () => {
  it("adds upcoming calendar events that do not exist as meetings", () => {
    const result = buildMeetingsLibrary(undefined, createCalendarEvents());

    expect(result.meetings).toHaveLength(2);
    expect(result.meetings.every((meeting) => meeting.origin === "calendar_event")).toBe(
      true
    );
  });

  it("suppresses calendar events that already exist as scheduled meetings", () => {
    const result = buildMeetingsLibrary(
      createMeetingsResponse(),
      createCalendarEvents()
    );

    expect(result.meetings).toHaveLength(2);
    expect(result.meetings.map((meeting) => meeting.title)).toEqual([
      "Design Sync",
      "Roadmap Review",
    ]);
    expect(result.meetings[0]?.origin).toBe("calendar_event");
    expect(result.meetings[1]?.origin).toBe("meeting");
  });
});
