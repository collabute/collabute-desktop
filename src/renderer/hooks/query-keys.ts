/**
 * Query key factories for TanStack Query
 * Follows factory pattern for consistent, type-safe cache key management
 */

export const meetingKeys = {
  all: ["meetings"] as const,
  lists: () => [...meetingKeys.all, "list"] as const,
  list: (filters?: { status?: string; page?: number; limit?: number }) =>
    [...meetingKeys.lists(), filters] as const,
  details: () => [...meetingKeys.all, "detail"] as const,
  detail: (id: string) => [...meetingKeys.details(), id] as const,
  transcripts: () => [...meetingKeys.all, "transcript"] as const,
  transcript: (id: string) => [...meetingKeys.transcripts(), id] as const,
  liveTranscripts: () => [...meetingKeys.all, "live-transcript"] as const,
  liveTranscript: (id: string) =>
    [...meetingKeys.liveTranscripts(), id] as const,
  notes: (id: string) => [...meetingKeys.all, "notes", id] as const,
  messages: (id: string) => [...meetingKeys.all, "messages", id] as const,
  prepReport: (id: string, calendarEventId: string | null) =>
    [...meetingKeys.all, "prep-report", id, calendarEventId] as const,
  internalShares: (id: string) =>
    [...meetingKeys.all, "internal-shares", id] as const,
};

export const calendarKeys = {
  all: ["calendar"] as const,
  events: (hoursAhead?: number) =>
    [...calendarKeys.all, "events", hoursAhead ?? 24] as const,
};

export const scheduleKeys = {
  all: ["schedules"] as const,
  lists: () => [...scheduleKeys.all, "list"] as const,
  list: () => [...scheduleKeys.lists()] as const,
  details: () => [...scheduleKeys.all, "detail"] as const,
  detail: (id: string) => [...scheduleKeys.details(), id] as const,
  runs: (id: string) => [...scheduleKeys.all, "runs", id] as const,
};
