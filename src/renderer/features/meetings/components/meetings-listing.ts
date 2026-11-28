import { getIntlLocale, t } from "@renderer/lib/i18n";
import type {
  MeetingListItem,
  MeetingParticipantPreview,
  MeetingSource,
  MeetingStatus,
} from "@shared/types";

export type MeetingSortOption = "smart" | "newest" | "oldest";
export type MeetingDateFilter =
  | "all"
  | "today"
  | "last_7_days"
  | "last_30_days"
  | "upcoming";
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

interface ApplyMeetingFiltersAndSortParams {
  searchQuery?: string;
  sort: MeetingSortOption;
  filters: MeetingAdvancedFilters;
  nowMs?: number;
}

const UPCOMING_PAST_TOLERANCE_MS = 2 * 60 * 1000;
export const NO_PARTICIPANT_FILTER_VALUE = "__no_participants__";

const STATUS_LABELS: Record<MeetingStatus, string> = {
  SCHEDULED: t("Scheduled"),
  IN_PROGRESS: t("In Progress"),
  PROCESSING: t("Processing"),
  TRANSCRIPT_READY: t("Transcript ready"),
  COMPLETED: t("Completed"),
  FAILED: t("Failed"),
};

const SOURCE_LABELS: Record<MeetingSource, string> = {
  MANUAL: t("Conference Room"),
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

  return leftTitle.localeCompare(rightTitle, getIntlLocale(), {
    sensitivity: "base",
  });
}

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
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
    meeting.taskCount > 0 ? t("has tasks") : t("no tasks"),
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
  return (
    toTimestamp(meeting.actualStart) ?? toTimestamp(meeting.scheduledStart)
  );
}

function isUpcomingMeeting(meeting: MeetingListItem, nowMs: number): boolean {
  if (!UPCOMING_STATUSES.includes(meeting.status)) return false;
  const startTime = buildUpcomingReferenceTime(meeting);
  if (startTime === null) return false;
  return startTime >= nowMs - UPCOMING_PAST_TOLERANCE_MS;
}

const IN_FLIGHT_STATUSES: MeetingStatus[] = [
  "IN_PROGRESS",
  "PROCESSING",
  "TRANSCRIPT_READY",
];

/**
 * The library lists meetings worth opening: upcoming, live or still being
 * written up, and finished ones that have a transcript and an overview.
 * Past meetings that were never recorded, or that failed, stay out.
 */
export function isListableMeeting(
  meeting: MeetingListItem,
  nowMs: number
): boolean {
  if (isUpcomingMeeting(meeting, nowMs)) return true;
  if (IN_FLIGHT_STATUSES.includes(meeting.status)) return true;
  return meeting.status === "COMPLETED" && meeting.hasTranscription;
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

function matchesLabelFilter(
  meeting: MeetingListItem,
  labels: string[]
): boolean {
  if (labels.length === 0) return true;

  const labelSet = new Set(labels);
  const meetingLabels = [
    `status:${meeting.status}`,
    `source:${meeting.source}`,
  ];
  return meetingLabels.some((label) => labelSet.has(label));
}

function matchesTaskFilter(
  meeting: MeetingListItem,
  taskFilter: MeetingTaskFilter
): boolean {
  if (taskFilter === "all") return true;
  if (taskFilter === "with_tasks") return meeting.taskCount > 0;
  return meeting.taskCount === 0;
}

export function applyMeetingFiltersAndSort(
  meetings: MeetingListItem[],
  params: ApplyMeetingFiltersAndSortParams
): MeetingListingResult {
  const nowMs = params.nowMs ?? Date.now();
  const queryTokens =
    params.searchQuery?.trim().toLowerCase().split(/\s+/).filter(Boolean) ?? [];

  const filtered = meetings.filter((meeting) => {
    if (queryTokens.length > 0) {
      const content = buildSearchContent(meeting);
      const matchesAllTokens = queryTokens.every((token) =>
        content.includes(token)
      );
      if (!matchesAllTokens) return false;
    }
    if (!matchesLabelFilter(meeting, params.filters.labels)) return false;
    if (!matchesParticipantsFilter(meeting, params.filters.participants))
      return false;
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
    .sort((left, right) =>
      left.label.localeCompare(right.label, getIntlLocale())
    );
}

export function buildMeetingLabelOptions(
  meetings: MeetingListItem[]
): MeetingFilterOption[] {
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const meeting of meetings) {
    pushOption(
      counts,
      labels,
      `status:${meeting.status}`,
      t("Status: {status}", { status: STATUS_LABELS[meeting.status] })
    );
    pushOption(
      counts,
      labels,
      `source:${meeting.source}`,
      t("Source: {source}", { source: SOURCE_LABELS[meeting.source] })
    );
  }

  return optionsFromMaps(counts, labels);
}

export function buildMeetingParticipantOptions(
  meetings: MeetingListItem[]
): MeetingFilterOption[] {
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const meeting of meetings) {
    const participants = meeting.participantsPreview ?? [];
    if (participants.length === 0 || meeting.participantCount === 0) {
      pushOption(
        counts,
        labels,
        NO_PARTICIPANT_FILTER_VALUE,
        t("No participants")
      );
      continue;
    }

    for (const participant of participants) {
      const value = buildParticipantValue(participant);
      if (value === NO_PARTICIPANT_FILTER_VALUE) continue;

      const label =
        participant.displayName?.trim() ||
        participant.email?.trim() ||
        t("Unknown");
      pushOption(counts, labels, value, label);
    }
  }

  return optionsFromMaps(counts, labels);
}
