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
};

export const calendarKeys = {
  all: ["calendar"] as const,
  events: (hoursAhead?: number) =>
    [...calendarKeys.all, "events", hoursAhead ?? 24] as const,
};
