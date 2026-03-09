import type {
  MeetingListItem,
  MeetingParticipantPreview,
  MeetingSource,
  MeetingStatus,
} from "../../../shared/types";

export type MeetingSortOption = "smart" | "newest" | "oldest";
export type MeetingDateFilter = "all" | "today" | "last_7_days" | "last_30_days" | "upcoming";
export type MeetingTaskFilter = "all" | "with_tasks" | "without_tasks";

export interface MeetingAdvancedFilters {
  labels: string[];
  participants: string[];
  date: MeetingDateFilter;
  task: MeetingTaskFilter;
}

export interface MeetingFilterOption {
  value: string;
  label: string;
  count: number;
}

export interface MeetingListingResult {
  mode: "smart" | "flat";
  total: number;
  flat: MeetingListItem[];
  upcoming: MeetingListItem[];
  recent: MeetingListItem[];
}

export interface MeetingListingResultFor<T extends MeetingListItem> {
  mode: "smart" | "flat";
  total: number;
  flat: T[];
  upcoming: T[];
  recent: T[];
}

interface ApplyMeetingFiltersAndSortParams {
  searchQuery?: string;
  sort: MeetingSortOption;
  filters: MeetingAdvancedFilters;
  nowMs?: number;
}

const UPCOMING_PAST_TOLERANCE_MS = 2 * 60 * 1000;
export const NO_PARTICIPANT_FILTER_VALUE = "__no_participants__";

const STATUS_LABELS: Record<MeetingStatus, string> = {
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In Progress",
  PROCESSING: "Processing",
  COMPLETED: "Completed",
  FAILED: "Failed",
};

const SOURCE_LABELS: Record<MeetingSource, string> = {
  MANUAL: "Manual",
  GOOGLE_MEET: "Google Meet",
  ZOOM: "Zoom",
};

const UPCOMING_STATUSES: MeetingStatus[] = ["SCHEDULED", "IN_PROGRESS"];

function toTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function compareByTimestampThenTitle(
  leftTime: number | null,
  rightTime: number | null,
  leftTitle: string,
  rightTitle: string,
  sort: Exclude<MeetingSortOption, "smart">
) {
  if (leftTime === null && rightTime !== null) return 1;
  if (leftTime !== null && rightTime === null) return -1;

  if (leftTime !== null && rightTime !== null && leftTime !== rightTime) {
    return sort === "newest" ? rightTime - leftTime : leftTime - rightTime;
  }

  return leftTitle.localeCompare(rightTitle, undefined, { sensitivity: "base" });
}

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function toMinuteBucketFromTimestamp(timestamp: number | null): string {
  if (timestamp === null) return "";
  return Math.floor(timestamp / 60_000).toString();
}

function buildDisplayDedupeKey(meeting: MeetingListItem): string {
  const primaryReferenceTime = buildRecentReferenceTime(meeting);
  return [
    normalizeText(meeting.title),
    meeting.source,
    meeting.status,
    toMinuteBucketFromTimestamp(primaryReferenceTime),
    meeting.participantCount.toString(),
    meeting.taskCount.toString(),
  ].join("::");
}

function isPreferredDisplayCandidate(current: MeetingListItem, next: MeetingListItem): boolean {
  const currentScore =
    (current.hasTranscription ? 2 : 0) +
    (current.actualEnd ? 2 : 0) +
    (current.actualStart ? 1 : 0) +
    Math.min(current.taskCount, 3);
  const nextScore =
    (next.hasTranscription ? 2 : 0) +
    (next.actualEnd ? 2 : 0) +
    (next.actualStart ? 1 : 0) +
    Math.min(next.taskCount, 3);

  if (nextScore !== currentScore) return nextScore > currentScore;

  const currentTime = buildRecentReferenceTime(current) ?? 0;
  const nextTime = buildRecentReferenceTime(next) ?? 0;
  return nextTime > currentTime;
}

function dedupeMeetingsForDisplay<T extends MeetingListItem>(meetings: T[]): T[] {
  const byId = new Map<string, T>();
  for (const meeting of meetings) {
    byId.set(meeting.id, meeting);
  }

  const bySemanticKey = new Map<string, T>();
  for (const meeting of byId.values()) {
    const key = buildDisplayDedupeKey(meeting);
    const existing = bySemanticKey.get(key);
    if (!existing || isPreferredDisplayCandidate(existing, meeting)) {
      bySemanticKey.set(key, meeting);
    }
  }

  return Array.from(bySemanticKey.values());
}

function buildSearchContent(meeting: MeetingListItem): string {
  const participantTokens =
    meeting.participantsPreview?.flatMap((participant) => [
      participant.displayName ?? "",
      participant.email ?? "",
    ]) ?? [];

  return [
    meeting.title ?? "",
    meeting.id,
    STATUS_LABELS[meeting.status],
    SOURCE_LABELS[meeting.source],
    ...participantTokens,
    meeting.taskCount > 0 ? "has tasks" : "no tasks",
  ]
    .join(" ")
    .toLowerCase();
}

function buildRecentReferenceTime(meeting: MeetingListItem): number | null {
  return (
    toTimestamp(meeting.actualEnd) ??
    toTimestamp(meeting.actualStart) ??
    toTimestamp(meeting.scheduledStart) ??
    toTimestamp(meeting.createdAt)
  );
}

function buildUpcomingReferenceTime(meeting: MeetingListItem): number | null {
  return toTimestamp(meeting.actualStart) ?? toTimestamp(meeting.scheduledStart);
}

function isUpcomingMeeting(meeting: MeetingListItem, nowMs: number): boolean {
  if (!UPCOMING_STATUSES.includes(meeting.status)) return false;
  const startTime = buildUpcomingReferenceTime(meeting);
  if (startTime === null) return false;
  return startTime >= nowMs - UPCOMING_PAST_TOLERANCE_MS;
}

function isSameLocalDay(timestamp: number, nowMs: number): boolean {
  const date = new Date(timestamp);
  const now = new Date(nowMs);
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function matchesDateFilter(
  meeting: MeetingListItem,
  dateFilter: MeetingDateFilter,
  nowMs: number
): boolean {
  if (dateFilter === "all") return true;

  if (dateFilter === "upcoming") {
    return isUpcomingMeeting(meeting, nowMs);
  }

  const referenceTime = buildRecentReferenceTime(meeting);
  if (referenceTime === null) return false;

  if (dateFilter === "today") {
    return isSameLocalDay(referenceTime, nowMs);
  }

  const days = dateFilter === "last_7_days" ? 7 : 30;
  const threshold = nowMs - days * 24 * 60 * 60 * 1000;
  return referenceTime >= threshold;
}

function buildParticipantValue(participant: MeetingParticipantPreview): string {
  const email = normalizeText(participant.email);
  if (email) return `email:${email}`;
  const displayName = normalizeText(participant.displayName);
  if (displayName) return `name:${displayName}`;
  return NO_PARTICIPANT_FILTER_VALUE;
}

function matchesParticipantsFilter(
  meeting: MeetingListItem,
  participantFilters: string[]
): boolean {
  if (participantFilters.length === 0) return true;

  const selected = new Set(participantFilters);
  const participants = meeting.participantsPreview ?? [];

  if (participants.length === 0 || meeting.participantCount === 0) {
    return selected.has(NO_PARTICIPANT_FILTER_VALUE);
  }

  return participants.some((participant) =>
    selected.has(buildParticipantValue(participant))
  );
}

function matchesLabelFilter(meeting: MeetingListItem, labels: string[]): boolean {
  if (labels.length === 0) return true;

  const labelSet = new Set(labels);
  const meetingLabels = [`status:${meeting.status}`, `source:${meeting.source}`];
  return meetingLabels.some((label) => labelSet.has(label));
}

function matchesTaskFilter(meeting: MeetingListItem, taskFilter: MeetingTaskFilter): boolean {
  if (taskFilter === "all") return true;
  if (taskFilter === "with_tasks") return meeting.taskCount > 0;
  return meeting.taskCount === 0;
}

export function applyMeetingFiltersAndSort<T extends MeetingListItem>(
  meetings: T[],
  params: ApplyMeetingFiltersAndSortParams
): MeetingListingResultFor<T> {
  const uniqueMeetings = dedupeMeetingsForDisplay(meetings);
  const nowMs = params.nowMs ?? Date.now();
  const queryTokens =
    params.searchQuery
      ?.trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean) ?? [];

  const filtered = uniqueMeetings.filter((meeting) => {
    if (queryTokens.length > 0) {
      const content = buildSearchContent(meeting);
      const matchesAllTokens = queryTokens.every((token) =>
        content.includes(token)
      );
      if (!matchesAllTokens) return false;
    }
    if (!matchesLabelFilter(meeting, params.filters.labels)) return false;
    if (!matchesParticipantsFilter(meeting, params.filters.participants)) return false;
    if (!matchesDateFilter(meeting, params.filters.date, nowMs)) return false;
    if (!matchesTaskFilter(meeting, params.filters.task)) return false;
    return true;
  });

  if (params.sort === "smart") {
    const upcoming = filtered
      .filter((meeting) => isUpcomingMeeting(meeting, nowMs))
      .sort((left, right) =>
        compareByTimestampThenTitle(
          buildUpcomingReferenceTime(left),
          buildUpcomingReferenceTime(right),
          left.title ?? "",
          right.title ?? "",
          "oldest"
        )
      );

    const recent = filtered
      .filter((meeting) => !isUpcomingMeeting(meeting, nowMs))
      .sort((left, right) =>
        compareByTimestampThenTitle(
          buildRecentReferenceTime(left),
          buildRecentReferenceTime(right),
          left.title ?? "",
          right.title ?? "",
          "newest"
        )
      );

    return {
      mode: "smart",
      total: filtered.length,
      flat: [],
      upcoming,
      recent,
    };
  }

  const flatSort: Exclude<MeetingSortOption, "smart"> =
    params.sort === "newest" ? "newest" : "oldest";

  return {
    mode: "flat",
    total: filtered.length,
    upcoming: [],
    recent: [],
    flat: filtered.sort((left, right) =>
      compareByTimestampThenTitle(
        buildRecentReferenceTime(left),
        buildRecentReferenceTime(right),
        left.title ?? "",
        right.title ?? "",
        flatSort
      )
    ),
  };
}

function pushOption(
  counts: Map<string, number>,
  labels: Map<string, string>,
  value: string,
  label: string
) {
  counts.set(value, (counts.get(value) ?? 0) + 1);
  if (!labels.has(value)) labels.set(value, label);
}

function optionsFromMaps(
  counts: Map<string, number>,
  labels: Map<string, string>
): MeetingFilterOption[] {
  return Array.from(counts.entries())
    .map(([value, count]) => ({
      value,
      count,
      label: labels.get(value) ?? value,
    }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function buildMeetingLabelOptions(
  meetings: MeetingListItem[]
): MeetingFilterOption[] {
  const uniqueMeetings = dedupeMeetingsForDisplay(meetings);
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const meeting of uniqueMeetings) {
    pushOption(
      counts,
      labels,
      `status:${meeting.status}`,
      `Status: ${STATUS_LABELS[meeting.status]}`
    );
    pushOption(
      counts,
      labels,
      `source:${meeting.source}`,
      `Source: ${SOURCE_LABELS[meeting.source]}`
    );
  }

  return optionsFromMaps(counts, labels);
}

export function buildMeetingParticipantOptions(
  meetings: MeetingListItem[]
): MeetingFilterOption[] {
  const uniqueMeetings = dedupeMeetingsForDisplay(meetings);
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const meeting of uniqueMeetings) {
    const participants = meeting.participantsPreview ?? [];
    if (participants.length === 0 || meeting.participantCount === 0) {
      pushOption(
        counts,
        labels,
        NO_PARTICIPANT_FILTER_VALUE,
        "No participants"
      );
      continue;
    }

    for (const participant of participants) {
      const value = buildParticipantValue(participant);
      if (value === NO_PARTICIPANT_FILTER_VALUE) continue;

      const label =
        participant.displayName?.trim() || participant.email?.trim() || "Unknown";
      pushOption(counts, labels, value, label);
    }
  }

  return optionsFromMaps(counts, labels);
}
