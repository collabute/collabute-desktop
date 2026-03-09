import type {
  CalendarEvent,
  MeetingListItem,
  MeetingListResponse,
} from "./types";

export interface MeetingsLibraryItem extends MeetingListItem {
  origin: "meeting" | "calendar_event";
  calendarEvent?: CalendarEvent;
}

export interface MeetingsLibraryResponse {
  meetings: MeetingsLibraryItem[];
  total: number;
}

function inferMeetingSourceFromUrl(meetingUrl: string | null): MeetingListItem["source"] {
  if (!meetingUrl) return "MANUAL";
  try {
    const host = new URL(meetingUrl).hostname.toLowerCase();
    if (host.includes("meet.google.com")) return "GOOGLE_MEET";
    if (host.includes("zoom.us")) return "ZOOM";
    return "MANUAL";
  } catch {
    return "MANUAL";
  }
}

function normalizeMeetingTitle(title: string | null | undefined): string {
  return (title ?? "").trim().toLowerCase();
}

function buildMeetingMatchKey(
  title: string | null | undefined,
  scheduledStart: string | null | undefined
) {
  return `${normalizeMeetingTitle(title)}::${scheduledStart ?? ""}`;
}

function toCalendarMeetingItem(event: CalendarEvent): MeetingsLibraryItem {
  return {
    id: `calendar:${event.id}`,
    title: event.title || "Untitled Meeting",
    source: inferMeetingSourceFromUrl(event.meetingUrl),
    status: "SCHEDULED",
    scheduledStart: event.startTime,
    actualStart: null,
    actualEnd: null,
    createdAt: event.startTime,
    participantCount: event.attendees.length,
    taskCount: 0,
    hasTranscription: false,
    participantsPreview: [],
    viewerAccess: {
      kind: "participant",
      sharedBy: null,
      canShare: false,
      canRegenerateSummary: false,
    },
    origin: "calendar_event",
    calendarEvent: event,
  };
}

export function buildMeetingsLibrary(
  meetingsResponse: MeetingListResponse | undefined,
  calendarEvents: CalendarEvent[] | undefined
): MeetingsLibraryResponse {
  const realMeetings = (meetingsResponse?.meetings ?? []).map((meeting) => ({
    ...meeting,
    origin: "meeting" as const,
  }));

  const existingMatches = new Set(
    realMeetings.map((meeting) =>
      buildMeetingMatchKey(meeting.title, meeting.scheduledStart)
    )
  );

  const syntheticEvents = (calendarEvents ?? [])
    .filter(
      (event) => !existingMatches.has(buildMeetingMatchKey(event.title, event.startTime))
    )
    .map(toCalendarMeetingItem);

  return {
    meetings: [...syntheticEvents, ...realMeetings],
    total: syntheticEvents.length + realMeetings.length,
  };
}
