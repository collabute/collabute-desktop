import type { CalendarEvent } from "../../../shared/types";

/**
 * How far around "now" a calendar event may sit and still be matched to the
 * call by title. Title matches outside this window are some other meeting.
 */
export const TITLE_MATCH_WINDOW_MS = 15 * 60 * 1000;

export type CalendarMatchLogger = (
  message: string,
  details?: Record<string, unknown>
) => void;

export function normalizeMeetingUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return `${parsed.origin}${parsed.pathname}`
      .replace(/\/+$/, "")
      .toLowerCase();
  } catch {
    return value.trim().replace(/\/+$/, "").toLowerCase();
  }
}

export function normalizeMeetingMatchText(value?: string | null): string {
  if (!value) return "";

  return value
    .trim()
    .toLowerCase()
    .replace(/\bgoogle chrome\b/g, "")
    .replace(/\bmicrosoft edge\b/g, "")
    .replace(/\bchrome\b/g, "")
    .replace(/\bedge\b/g, "")
    .replace(/\bbrave\b/g, "")
    .replace(/\bslack\b/g, "")
    .replace(/\bgoogle meet\b/g, "meet")
    .replace(/\bmeet\s*-\s*/g, "")
    .replace(/[|()[\]{}]/g, " ")
    .replace(/[-:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isFuzzyMeetingTitleMatch(
  candidateTitle: string,
  currentTitle: string
): boolean {
  if (!candidateTitle || !currentTitle) return false;
  if (candidateTitle === currentTitle) return true;
  if (candidateTitle.length < 4 || currentTitle.length < 4) return false;
  return (
    candidateTitle.includes(currentTitle) ||
    currentTitle.includes(candidateTitle)
  );
}

function parseTime(value?: string | null): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

/** True when the event starts by now + 15 min and ends no earlier than now - 15 min. */
export function isEventAroundNow(event: CalendarEvent, now: number): boolean {
  const start = parseTime(event.startTime);
  const end = parseTime(event.endTime);
  if (start === null || end === null) return false;
  return (
    start <= now + TITLE_MATCH_WINDOW_MS && end >= now - TITLE_MATCH_WINDOW_MS
  );
}

/**
 * Picks the occurrence closest to now: an event in progress first, then the
 * one whose start is nearest. Events without usable times come last, in
 * their original order.
 */
export function pickClosestEvent(
  events: CalendarEvent[],
  now: number
): CalendarEvent | null {
  let best: CalendarEvent | null = null;
  let bestRank: [number, number] | null = null;

  for (const event of events) {
    const start = parseTime(event.startTime);
    const end = parseTime(event.endTime);
    const rank: [number, number] =
      start === null
        ? [2, Number.POSITIVE_INFINITY]
        : [
            end !== null && start <= now && end >= now ? 0 : 1,
            Math.abs(start - now),
          ];

    if (
      !bestRank ||
      rank[0] < bestRank[0] ||
      (rank[0] === bestRank[0] && rank[1] < bestRank[1])
    ) {
      best = event;
      bestRank = rank;
    }
  }

  return best;
}

/**
 * Finds the calendar event that is this call. Order: event id, meeting URL
 * (closest occurrence), then exact and fuzzy title, where a title only counts
 * for an event happening around now whose link does not contradict the
 * call's link.
 */
export function findMatchingCalendarEvent(input: {
  calendarEventId?: string;
  title?: string;
  meetingUrl?: string | null;
  events: CalendarEvent[];
  now?: number;
  log?: CalendarMatchLogger;
}): CalendarEvent | null {
  const now = input.now ?? Date.now();
  const log = input.log;
  const normalizedTitle = normalizeMeetingMatchText(input.title);
  const normalizedUrl = normalizeMeetingUrl(input.meetingUrl);

  log?.("[Main] Matching calendar event for current call:", {
    calendarEventId: input.calendarEventId ?? null,
    title: input.title ?? null,
    normalizedTitle,
    meetingUrl: input.meetingUrl ?? null,
    normalizedUrl,
    candidateCount: input.events.length,
  });

  if (input.calendarEventId) {
    const directMatch = input.events.find(
      (event) => event.id === input.calendarEventId
    );
    if (directMatch) {
      log?.("[Main] Matched calendar event by event id:", {
        id: directMatch.id,
        title: directMatch.title,
      });
      return directMatch;
    }
  }

  if (normalizedUrl) {
    const urlMatch = pickClosestEvent(
      input.events.filter(
        (event) => normalizeMeetingUrl(event.meetingUrl) === normalizedUrl
      ),
      now
    );
    if (urlMatch) {
      log?.("[Main] Matched calendar event by meeting URL:", {
        id: urlMatch.id,
        title: urlMatch.title,
        meetingUrl: urlMatch.meetingUrl,
        startTime: urlMatch.startTime,
      });
      return urlMatch;
    }
  }

  if (normalizedTitle) {
    const titleCandidates = input.events.filter((event) => {
      if (!isEventAroundNow(event, now)) return false;
      const eventUrl = normalizeMeetingUrl(event.meetingUrl);
      // The call's own link wins over a title that only looks the same.
      if (normalizedUrl && eventUrl && eventUrl !== normalizedUrl) {
        return false;
      }
      return true;
    });

    const exactTitleMatch = pickClosestEvent(
      titleCandidates.filter(
        (event) => normalizeMeetingMatchText(event.title) === normalizedTitle
      ),
      now
    );
    if (exactTitleMatch) {
      log?.("[Main] Matched calendar event by normalized title:", {
        id: exactTitleMatch.id,
        title: exactTitleMatch.title,
        startTime: exactTitleMatch.startTime,
      });
      return exactTitleMatch;
    }

    const fuzzyTitleMatch = pickClosestEvent(
      titleCandidates.filter((event) =>
        isFuzzyMeetingTitleMatch(
          normalizeMeetingMatchText(event.title),
          normalizedTitle
        )
      ),
      now
    );
    if (fuzzyTitleMatch) {
      log?.("[Main] Matched calendar event by fuzzy title:", {
        id: fuzzyTitleMatch.id,
        title: fuzzyTitleMatch.title,
        startTime: fuzzyTitleMatch.startTime,
      });
      return fuzzyTitleMatch;
    }
  }

  log?.("[Main] No calendar event matched current call");
  return null;
}

/** The detected call link stays the meeting's link; the event's is a fallback. */
export function resolveRecordingMeetingUrl(
  detectedMeetingUrl: string | null | undefined,
  matchedEvent: Pick<CalendarEvent, "meetingUrl"> | null
): string | null {
  return detectedMeetingUrl ?? matchedEvent?.meetingUrl ?? null;
}
