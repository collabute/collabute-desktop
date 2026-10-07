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

export const feedbackKeys = {
  all: ["feedback"] as const,
  lists: () => [...feedbackKeys.all, "list"] as const,
  list: (filters?: { page?: number; limit?: number; sourceType?: string }) =>
    [...feedbackKeys.lists(), filters] as const,
  details: () => [...feedbackKeys.all, "detail"] as const,
  detail: (id: string) => [...feedbackKeys.details(), id] as const,
  search: (query: string) => [...feedbackKeys.all, "search", query] as const,
};

export const insightsKeys = {
  all: ["insights"] as const,
  dashboard: () => [...insightsKeys.all, "dashboard"] as const,
  painPoints: (options?: { page?: number; limit?: number }) =>
    [...insightsKeys.all, "pain-points", options] as const,
  featureRequests: (options?: { page?: number; limit?: number }) =>
    [...insightsKeys.all, "feature-requests", options] as const,
  details: () => [...insightsKeys.all, "detail"] as const,
  detail: (id: string) => [...insightsKeys.details(), id] as const,
  trends: (timeRange?: string) =>
    [...insightsKeys.all, "trends", timeRange] as const,
};

export const recommendationsKeys = {
  all: ["recommendations"] as const,
  lists: () => [...recommendationsKeys.all, "list"] as const,
  list: (filters?: { status?: string; priority?: string }) =>
    [...recommendationsKeys.lists(), filters] as const,
};

export const scheduleKeys = {
  all: ["schedules"] as const,
  lists: () => [...scheduleKeys.all, "list"] as const,
  list: () => [...scheduleKeys.lists()] as const,
  details: () => [...scheduleKeys.all, "detail"] as const,
  detail: (id: string) => [...scheduleKeys.details(), id] as const,
  runs: (id: string) => [...scheduleKeys.all, "runs", id] as const,
};
