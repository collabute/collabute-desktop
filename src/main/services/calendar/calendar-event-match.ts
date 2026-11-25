import type { CalendarEvent } from "../../../shared/types";

/**
 * How far around "now" a calendar event may sit and still be matched to the
 * call by link or title. Events outside this window are some other meeting.
 */
export const MATCH_WINDOW_MS = 15 * 60 * 1000;

/** Events this long (or with date-only times) are all-day, never a call. */
const ALL_DAY_MIN_DURATION_MS = 23 * 60 * 60 * 1000;

/** The shorter title must be at least this long for a fuzzy match. */
const MIN_FUZZY_TITLE_LENGTH = 5;

/**
 * Titles that name an app or a placeholder rather than a meeting, after
 * `normalizeMeetingMatchText`. Covers the detector's fallbacks ("Meeting",
 * "Zoom meeting"), the recording fallback ("Current meeting") and the source
 * labels ("Google Meet", "Microsoft Teams", "Webex", "Slack Huddle").
 */
const GENERIC_MEETING_TITLES = new Set([
  "meeting",
  "meetings",
  "current meeting",
  "new meeting",
  "untitled",
  "untitled meeting",
  "call",
  "video call",
  "zoom",
  "zoom.us",
  "zoom meeting",
  "zoom call",
  "meet",
  "google meet",
  "teams",
  "microsoft teams",
  "teams meeting",
  "microsoft teams meeting",
  "webex",
  "webex meeting",
  "huddle",
  "slack huddle",
  "discord",
]);

const ZOOM_HOST = /(?:^|\.)zoom\.us$/u;
const ZOOM_MEETING_PATH = /^\/(?:j|s|w|wc(?:\/join)?)\/(\d+)(?:\/|$)/u;
const MEET_HOST = "meet.google.com";
const MEET_CODE = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/u;
const TEAMS_HOST = /(?:^|\.)teams\.(?:microsoft|live)\.com$/u;
const TEAMS_MEETUP_JOIN = /meetup-join\/([^/?#&]+)/iu;

export type CalendarMatchLogger = (
  message: string,
  details?: Record<string, unknown>
) => void;

function safeDecode(value: string): string {
  let current = value;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      break;
    }
  }
  return current;
}

/**
 * Comparable identity of a meeting link, or null when the link doesn't say
 * which meeting it is. Mirrors `meetingUrlKey` in collabute-meeting-service
 * (`src/transcription/speaker-naming.util.ts`), with Meet, Teams and query
 * handling on top:
 * - Meet keys by meeting code (`meet:abc-defg-hij`), wherever it sits in the path.
 * - Zoom (`*.zoom.us`) keys by numeric meeting ID (`zoom:123456789`).
 * - Teams keys by the `meetup-join` thread, also inside a `/v2/#/...` fragment;
 *   a Teams link without one is unknown.
 * - Anything else keys by host (without `www.`) plus lowercased path plus the
 *   query string, so Webex `j.php?MTID=` links stay distinct.
 */
export function meetingUrlKey(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;

  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z\d+.-]*:\/\//iu.test(raw) ? raw : `https://${raw}`
    );
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./u, "");
  if (!host) return null;

  if (host === MEET_HOST) {
    const code = url.pathname
      .toLowerCase()
      .split("/")
      .find((segment) => MEET_CODE.test(segment));
    return code ? `meet:${code}` : null;
  }

  if (ZOOM_HOST.test(host)) {
    const zoomId =
      ZOOM_MEETING_PATH.exec(url.pathname)?.[1] ??
      /^\d+$/u.exec(url.searchParams.get("confno") ?? "")?.[0];
    if (zoomId) return `zoom:${zoomId}`;
  }

  if (TEAMS_HOST.test(host)) {
    const thread = TEAMS_MEETUP_JOIN.exec(
      safeDecode(`${url.pathname}${url.hash}`)
    )?.[1];
    return thread ? `teams:${safeDecode(thread).toLowerCase()}` : null;
  }

  const path = url.pathname.replace(/\/+$/u, "").toLowerCase();
  return `${host}${path}${url.search}`;
}

/**
 * True only when both links identify a meeting and they are different
 * meetings. An unknown link on either side is not a conflict.
 */
export function meetingUrlsConflict(
  left: string | null | undefined,
  right: string | null | undefined
): boolean {
  const leftKey = meetingUrlKey(left);
  const rightKey = meetingUrlKey(right);
  return Boolean(leftKey && rightKey && leftKey !== rightKey);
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

/** True for titles that only name an app or a placeholder (input is normalized). */
export function isGenericMeetingTitle(normalizedTitle: string): boolean {
  return !normalizedTitle || GENERIC_MEETING_TITLES.has(normalizedTitle);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWords(haystack: string, words: string): boolean {
  return new RegExp(
    `(^|[^\\p{L}\\p{N}])${escapeRegExp(words)}($|[^\\p{L}\\p{N}])`,
    "u"
  ).test(haystack);
}

/** Whole-word containment of one normalized title in the other. */
export function isFuzzyMeetingTitleMatch(
  candidateTitle: string,
  currentTitle: string
): boolean {
  if (!candidateTitle || !currentTitle) return false;
  if (candidateTitle === currentTitle) return true;
  const [shorter, longer] =
    candidateTitle.length <= currentTitle.length
      ? [candidateTitle, currentTitle]
      : [currentTitle, candidateTitle];
  if (shorter.length < MIN_FUZZY_TITLE_LENGTH) return false;
  if (isGenericMeetingTitle(shorter)) return false;
  return containsWords(longer, shorter);
}

function parseTime(value?: string | null): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

/** All-day events: date-only times, or lasting (nearly) a day or more. */
export function isAllDayEvent(event: CalendarEvent): boolean {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/u;
  if (
    dateOnly.test(event.startTime ?? "") ||
    dateOnly.test(event.endTime ?? "")
  ) {
    return true;
  }
  const start = parseTime(event.startTime);
  const end = parseTime(event.endTime);
  return (
    start !== null && end !== null && end - start >= ALL_DAY_MIN_DURATION_MS
  );
}

/**
 * True when a timed (not all-day) event starts by now + 15 min and ends no
 * earlier than now - 15 min.
 */
export function isEventAroundNow(event: CalendarEvent, now: number): boolean {
  const start = parseTime(event.startTime);
  const end = parseTime(event.endTime);
  if (start === null || end === null) return false;
  if (isAllDayEvent(event)) return false;
  return start <= now + MATCH_WINDOW_MS && end >= now - MATCH_WINDOW_MS;
}

/**
 * Picks the occurrence closest to now: an event in progress first, then the
 * one whose start is nearest.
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
 * Finds the calendar event that is this call. Order: event id, meeting link,
 * then exact and fuzzy title. Link and title matches only count for a timed
 * event happening around now, and the closest occurrence wins. Any match
 * whose link clearly points at a different meeting than the call's is
 * rejected.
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
  const urlKey = meetingUrlKey(input.meetingUrl);
  const conflictsWithCall = (event: CalendarEvent) =>
    meetingUrlsConflict(input.meetingUrl, event.meetingUrl);

  log?.("[Main] Matching calendar event for current call:", {
    calendarEventId: input.calendarEventId ?? null,
    title: input.title ?? null,
    normalizedTitle,
    meetingUrl: input.meetingUrl ?? null,
    urlKey,
    candidateCount: input.events.length,
  });

  if (input.calendarEventId) {
    const directMatch = input.events.find(
      (event) => event.id === input.calendarEventId
    );
    if (directMatch && conflictsWithCall(directMatch)) {
      log?.("[Main] Rejected calendar event id match, link differs:", {
        id: directMatch.id,
        title: directMatch.title,
        meetingUrl: directMatch.meetingUrl,
      });
    } else if (directMatch) {
      log?.("[Main] Matched calendar event by event id:", {
        id: directMatch.id,
        title: directMatch.title,
      });
      return directMatch;
    }
  }

  const eventsAroundNow = input.events.filter((event) =>
    isEventAroundNow(event, now)
  );

  if (urlKey) {
    const urlMatch = pickClosestEvent(
      eventsAroundNow.filter(
        (event) => meetingUrlKey(event.meetingUrl) === urlKey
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

  if (normalizedTitle && !isGenericMeetingTitle(normalizedTitle)) {
    const titleCandidates = eventsAroundNow
      .filter((event) => !conflictsWithCall(event))
      .map((event) => ({
        event,
        title: normalizeMeetingMatchText(event.title),
      }))
      .filter(({ title }) => !isGenericMeetingTitle(title));

    const exactTitleMatch = pickClosestEvent(
      titleCandidates
        .filter(({ title }) => title === normalizedTitle)
        .map(({ event }) => event),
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
      titleCandidates
        .filter(({ title }) => isFuzzyMeetingTitleMatch(title, normalizedTitle))
        .map(({ event }) => event),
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
