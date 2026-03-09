import type { MeetingListItem, MeetingListQuery, MeetingListResponse } from "./types";

export type MeetingsListErrorCode =
  | "OFFLINE"
  | "UNAUTHENTICATED"
  | "HTTP_ERROR"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE";

export interface MeetingsListErrorShape {
  code: MeetingsListErrorCode;
  message: string;
}

const ERROR_PREFIX = "MEETINGS_LIST_ERROR::";

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function fallbackPage(query?: MeetingListQuery): number {
  return query?.page ?? 1;
}

function fallbackLimit(query?: MeetingListQuery): number {
  return query?.limit ?? 20;
}

function normalizeMeetingItem(item: unknown): MeetingListItem | null {
  if (!item || typeof item !== "object") return null;

  const maybeMeeting = item as Partial<MeetingListItem>;
  if (typeof maybeMeeting.id !== "string" || maybeMeeting.id.trim().length === 0) {
    return null;
  }

  return maybeMeeting as MeetingListItem;
}

export function normalizeMeetingListResponse(
  payload: unknown,
  query?: MeetingListQuery
): MeetingListResponse {
  const fallback = {
    page: fallbackPage(query),
    limit: fallbackLimit(query),
  };

  const record =
    payload && typeof payload === "object"
      ? (payload as Partial<MeetingListResponse>)
      : {};

  const meetingsInput = Array.isArray(record.meetings) ? record.meetings : [];
  const dedupedMeetings = new Map<string, MeetingListItem>();

  for (const item of meetingsInput) {
    const meeting = normalizeMeetingItem(item);
    if (!meeting) continue;
    dedupedMeetings.set(meeting.id, meeting);
  }

  const meetings = Array.from(dedupedMeetings.values());
  const total = isFiniteNumber(record.total) ? record.total : meetings.length;
  const page = isFiniteNumber(record.page) ? record.page : fallback.page;
  const limit = isFiniteNumber(record.limit) ? record.limit : fallback.limit;
  const totalPages =
    isFiniteNumber(record.totalPages) && record.totalPages >= 0
      ? record.totalPages
      : Math.ceil(total / Math.max(limit, 1));

  return {
    meetings,
    total,
    page,
    limit,
    totalPages,
  };
}

export function serializeMeetingsListError(
  code: MeetingsListErrorCode,
  message: string
): string {
  return `${ERROR_PREFIX}${JSON.stringify({ code, message } satisfies MeetingsListErrorShape)}`;
}

export function parseMeetingsListError(
  error: unknown
): MeetingsListErrorShape | null {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : null;

  if (!message?.startsWith(ERROR_PREFIX)) return null;

  try {
    const parsed = JSON.parse(message.slice(ERROR_PREFIX.length)) as Partial<MeetingsListErrorShape>;
    if (
      !parsed ||
      typeof parsed.code !== "string" ||
      typeof parsed.message !== "string"
    ) {
      return null;
    }
    return {
      code: parsed.code as MeetingsListErrorCode,
      message: parsed.message,
    };
  } catch {
    return null;
  }
}
