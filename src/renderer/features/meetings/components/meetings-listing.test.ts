import { describe, expect, it } from "bun:test";
import {
  createDefaultMeetingViewerAccess,
  type MeetingListItem,
} from "@shared/types";
import {
  NO_PARTICIPANT_FILTER_VALUE,
  applyPendingSuggestionCounts,
  applyMeetingFiltersAndSort,
  buildMeetingLabelOptions,
  buildMeetingParticipantOptions,
} from "./meetings-listing";

function createMeeting(
  overrides: Partial<MeetingListItem> = {}
): MeetingListItem {
  return {
    id: "meeting-1",
    title: "Meeting",
    source: "GOOGLE_MEET",
    status: "COMPLETED",
    scheduledStart: "2026-02-25T10:00:00.000Z",
    actualStart: "2026-02-25T10:00:00.000Z",
    actualEnd: "2026-02-25T10:30:00.000Z",
    createdAt: "2026-02-25T09:55:00.000Z",
    participantCount: 2,
    taskCount: 1,
    hasTranscription: true,
    viewerAccess: createDefaultMeetingViewerAccess(),
    participantsPreview: [
      {
        email: "alice@example.com",
        displayName: "Alice",
        avatarUrl: null,
        avatarSource: "fallback",
      },
    ],
    ...overrides,
  };
}

describe("meetings-listing", () => {
  it("uses pending meeting suggestions as the task count shown in the library", () => {
    const meetings = [
      createMeeting({ id: "with-suggestions", taskCount: 0 }),
      createMeeting({ id: "without-suggestions", taskCount: 7 }),
    ];

    expect(
      applyPendingSuggestionCounts(meetings, {
        "with-suggestions": 2,
      }).map(({ id, taskCount }) => ({ id, taskCount }))
    ).toEqual([
      { id: "with-suggestions", taskCount: 2 },
      { id: "without-suggestions", taskCount: 0 },
    ]);
  });

  it("keeps smart mode and splits into upcoming/recent", () => {
    const meetings = [
      createMeeting({
        id: "upcoming",
        status: "SCHEDULED",
        actualStart: null,
        actualEnd: null,
        scheduledStart: "2026-02-25T12:00:00.000Z",
      }),
      createMeeting({
        id: "recent",
        status: "COMPLETED",
        actualEnd: "2026-02-25T09:00:00.000Z",
      }),
    ];

    const result = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "smart",
      filters: {
        labels: [],
        participants: [],
        date: "all",
        task: "all",
      },
      nowMs: Date.parse("2026-02-25T10:00:00.000Z"),
    });

    expect(result.mode).toBe("smart");
    expect(result.upcoming.map((meeting) => meeting.id)).toEqual(["upcoming"]);
    expect(result.recent.map((meeting) => meeting.id)).toEqual(["recent"]);
  });

  it("sorts flat newest first", () => {
    const meetings = [
      createMeeting({
        id: "older",
        actualEnd: "2026-02-24T12:00:00.000Z",
      }),
      createMeeting({
        id: "newer",
        actualEnd: "2026-02-25T12:00:00.000Z",
      }),
    ];

    const result = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "newest",
      filters: {
        labels: [],
        participants: [],
        date: "all",
        task: "all",
      },
    });

    expect(result.mode).toBe("flat");
    expect(result.flat.map((meeting) => meeting.id)).toEqual([
      "newer",
      "older",
    ]);
  });

  it("sorts flat oldest first", () => {
    const meetings = [
      createMeeting({
        id: "older",
        actualEnd: "2026-02-24T12:00:00.000Z",
      }),
      createMeeting({
        id: "newer",
        actualEnd: "2026-02-25T12:00:00.000Z",
      }),
    ];

    const result = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "oldest",
      filters: {
        labels: [],
        participants: [],
        date: "all",
        task: "all",
      },
    });

    expect(result.flat.map((meeting) => meeting.id)).toEqual([
      "older",
      "newer",
    ]);
  });

  it("filters by keyword tokens from title and participant", () => {
    const meetings = [
      createMeeting({
        id: "one",
        title: "Product Strategy",
        participantsPreview: [
          {
            email: "alice@example.com",
            displayName: "Alice",
            avatarUrl: null,
            avatarSource: "fallback",
          },
        ],
      }),
      createMeeting({
        id: "two",
        title: "Engineering Standup",
        participantsPreview: [
          {
            email: "bob@example.com",
            displayName: "Bob",
            avatarUrl: null,
            avatarSource: "fallback",
          },
        ],
      }),
    ];

    const result = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "product alice",
      sort: "newest",
      filters: {
        labels: [],
        participants: [],
        date: "all",
        task: "all",
      },
    });

    expect(result.flat.map((meeting) => meeting.id)).toEqual(["one"]);
  });

  it("filters by date preset today", () => {
    const meetings = [
      createMeeting({
        id: "today",
        actualEnd: "2026-02-25T08:00:00.000Z",
      }),
      createMeeting({
        id: "older",
        actualEnd: "2026-02-24T08:00:00.000Z",
      }),
    ];

    const result = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "newest",
      filters: {
        labels: [],
        participants: [],
        date: "today",
        task: "all",
      },
      nowMs: Date.parse("2026-02-25T12:00:00.000Z"),
    });

    expect(result.flat.map((meeting) => meeting.id)).toEqual(["today"]);
  });

  it("filters by with/without tasks", () => {
    const meetings = [
      createMeeting({ id: "with", taskCount: 3 }),
      createMeeting({ id: "without", taskCount: 0 }),
    ];

    const withTasks = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "newest",
      filters: {
        labels: [],
        participants: [],
        date: "all",
        task: "with_tasks",
      },
    });
    const withoutTasks = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "newest",
      filters: {
        labels: [],
        participants: [],
        date: "all",
        task: "without_tasks",
      },
    });

    expect(withTasks.flat.map((meeting) => meeting.id)).toEqual(["with"]);
    expect(withoutTasks.flat.map((meeting) => meeting.id)).toEqual(["without"]);
  });

  it("filters by labels (status/source)", () => {
    const meetings = [
      createMeeting({ id: "zoom", source: "ZOOM" }),
      createMeeting({ id: "google", source: "GOOGLE_MEET" }),
    ];

    const result = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "newest",
      filters: {
        labels: ["source:ZOOM"],
        participants: [],
        date: "all",
        task: "all",
      },
    });

    expect(result.flat.map((meeting) => meeting.id)).toEqual(["zoom"]);
  });

  it("filters by participant and no participants", () => {
    const meetings = [
      createMeeting({
        id: "alice",
        participantsPreview: [
          {
            email: "alice@example.com",
            displayName: "Alice",
            avatarUrl: null,
            avatarSource: "fallback",
          },
        ],
      }),
      createMeeting({
        id: "none",
        participantCount: 0,
        participantsPreview: [],
      }),
    ];

    const byAlice = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "newest",
      filters: {
        labels: [],
        participants: ["email:alice@example.com"],
        date: "all",
        task: "all",
      },
    });
    const noParticipants = applyMeetingFiltersAndSort(meetings, {
      searchQuery: "",
      sort: "newest",
      filters: {
        labels: [],
        participants: [NO_PARTICIPANT_FILTER_VALUE],
        date: "all",
        task: "all",
      },
    });

    expect(byAlice.flat.map((meeting) => meeting.id)).toEqual(["alice"]);
    expect(noParticipants.flat.map((meeting) => meeting.id)).toEqual(["none"]);
  });

  it("builds label and participant option lists", () => {
    const meetings = [
      createMeeting({
        source: "ZOOM",
        participantsPreview: [],
        participantCount: 0,
      }),
      createMeeting({
        source: "GOOGLE_MEET",
        participantsPreview: [
          {
            email: "kenny@example.com",
            displayName: "Kenny",
            avatarUrl: null,
            avatarSource: "fallback",
          },
        ],
      }),
    ];

    const labelOptions = buildMeetingLabelOptions(meetings);
    const participantOptions = buildMeetingParticipantOptions(meetings);

    expect(labelOptions.some((option) => option.value === "source:ZOOM")).toBe(
      true
    );
    expect(
      participantOptions.some(
        (option) => option.value === NO_PARTICIPANT_FILTER_VALUE
      )
    ).toBe(true);
    expect(
      participantOptions.some(
        (option) => option.value === "email:kenny@example.com"
      )
    ).toBe(true);
  });
});
