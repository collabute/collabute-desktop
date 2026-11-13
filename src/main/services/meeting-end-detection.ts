export type MeetingEndedReason =
  | "left_signal"
  | "absent"
  | "silence"
  | "calendar_end"
  | "sleep";

export interface WatchedMeeting {
  id: string;
  title: string;
  meetingUrl: string | null;
  appName: string;
  /** Calendar event end (ISO), when known — Granola calendar boost. */
  scheduledEnd?: string | null;
}

export interface SourceMeetingContext {
  windowTitle: string;
  meetingUrl: string | null;
}

export type WatchedPresence =
  | { kind: "present" }
  | { kind: "left_signal" }
  | { kind: "absent" };

/** Consecutive successful absences before declaring the meeting ended (~20s at 5s poll). */
export const ABSENCE_MISS_THRESHOLD = 4;
/** Leave titles/URLs must hold across this many polls — never fire on a single glance. */
export const LEAVE_SIGNAL_CONFIRMATIONS = 3;
/** Never auto-end in the first 5 minutes of a watched meeting. */
export const WATCH_END_GRACE_MS = 5 * 60_000;
/**
 * After grace, both desktop and mic must stay quiet this long before the
 * end popup. Either channel with speech blocks it.
 */
export const DUAL_SILENCE_MS = 90_000;
/**
 * Window and title signals alone never end a recording (tab probing flickers
 * mid-call). Paired with quiet audio they end it sooner than DUAL_SILENCE_MS:
 * a confirmed leave screen needs this much quiet...
 */
export const LEFT_SIGNAL_SILENCE_MS = 20_000;
/**
 * ...and the call app/tab being gone for ABSENCE_MISS_THRESHOLD polls this
 * much (kept long: tab probing can flicker during a quiet screen share).
 */
export const ABSENT_SILENCE_MS = 60_000;
/**
 * Recordings with no call app (rooms, hand starts): once the calendar event
 * that started after the recording began is this far past its end...
 */
export const CALENDAR_END_OVERRUN_MS = 2 * 60_000;
/** ...this much quiet ends the recording. */
export const CALENDAR_END_SILENCE_MS = 45_000;
/**
 * A meeting room's quiet past its calendar end: far-field voices often sit
 * under the speech threshold, and nobody may be at the laptop to cancel.
 */
export const ROOM_CALENDAR_END_SILENCE_MS = 3 * 60_000;
/**
 * Recordings with no call app that aren't meeting rooms end on plain quiet
 * only after speech was heard, and only after this long: nobody may be
 * watching, and on headphones without system audio the mic hears just one
 * side of the conversation.
 */
export const NO_CALL_APP_SILENCE_MS = 10 * 60_000;
/**
 * Recent mic/system speech blocks window-based end paths.
 * Screen Recording permission already powers this via system-audio capture.
 */
export const AUDIO_END_VETO_MS = 45_000;
/** After the user cancels the end popup, do not re-prompt immediately. */
export const END_REPROMPT_COOLDOWN_MS = 2 * 60_000;
export const SOFT_CANCEL_MS = 8000;

const LEAVE_TITLE_PATTERNS = [
  /you've left/i,
  /you have left/i,
  /left the meeting/i,
  /left the call/i,
  /left the huddle/i,
  // Zoom/Meet leave screens — avoid bare "rejoin" matching unrelated pages.
  /^\s*rejoin(\b|\s*\|)/i,
  /\brejoin (the )?(meeting|call|huddle)\b/i,
  /\brejoin\b.*\b(zoom|meet|teams|webex)\b/i,
  /how was (the )?(meeting|call|quality)/i,
  /\bcall ended\b/i,
  /\bmeeting ended\b/i,
  /thanks for (joining|your time)/i,
  /rate (your )?(meeting|call)/i,
  /meeting quality/i,
  /post[- ]meeting/i,
];

const LIVE_TITLE_PATTERNS = [
  /google meet/,
  /\bzoom\b/,
  /microsoft teams/,
  /\bwebex\b/,
  /\bhuddle\b/,
  /\bmeet\b/,
  /\bcall with\b/,
  /\bin a call\b/,
  /\bvoice call\b/,
  /\bmeeting controls\b/,
];

const MEETING_URL_PATTERNS = [
  /https?:\/\/meet\.google\.com\/(?:_meet\/)?[a-z]{3}-[a-z]{4}-[a-z]{3}(?:[/?#]|$)/,
  /https?:\/\/([a-z0-9-]+\.)?zoom\.us\/(j|w|wc)\//,
  /https?:\/\/teams\.microsoft\.com\/.*meetup-join/,
  /https?:\/\/([a-z0-9-]+\.)?webex\.com\/(meet|join)\//,
  /https?:\/\/([a-z0-9-]+\.)?slack\.com\/huddle/,
];

export function normalizeMeetingUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    parsed.search = "";
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host}${path}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase() || null;
  }
}

export function isMeetingLeaveTitle(title: string): boolean {
  const value = title.trim();
  if (!value) return false;
  return LEAVE_TITLE_PATTERNS.some((pattern) => pattern.test(value));
}

/** True when a previously-watched meeting URL has navigated to a non-meeting page. */
export function isMeetingLeaveUrl(
  currentUrl: string | null,
  watchedUrl: string | null
): boolean {
  const watched = normalizeMeetingUrl(watchedUrl);
  if (!watched) return false;

  const current = normalizeMeetingUrl(currentUrl);
  // Missing/empty URL is common during tab churn — not evidence of leave.
  if (!current) return false;

  if (current === watched) return false;

  // Still on a live meeting URL for the same host family → not a leave by URL alone.
  if (isLiveMeetingUrl(current)) {
    return false;
  }

  return urlsShareMeetingHost(watched, current);
}

export function isLiveMeetingUrl(url: string | null): boolean {
  if (!url) return false;
  const value = url.toLowerCase();
  return MEETING_URL_PATTERNS.some((pattern) => pattern.test(value));
}

export function extractMeetingCode(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;

  return (
    normalized.match(/\b([a-z]{3}-[a-z]{4}-[a-z]{3})\b/)?.[1] ??
    normalized.match(/\b([a-z]{3}-[a-z]{3}-[a-z]{4})\b/)?.[1] ??
    null
  );
}

export function isLikelyMeetingCode(title: string): boolean {
  const value = title.trim().toLowerCase();
  if (!value) return false;

  return (
    /\b[a-z]{3}-[a-z]{4}-[a-z]{3}\b/.test(value) ||
    /\b[a-z]{3}-[a-z]{3}-[a-z]{4}\b/.test(value) ||
    /\bmeeting id[:\s]+\d{9,12}\b/.test(value)
  );
}

export function isLiveMeetingTitle(title: string): boolean {
  const value = title.trim().toLowerCase();
  if (!value || isMeetingLeaveTitle(value)) return false;
  return LIVE_TITLE_PATTERNS.some((pattern) => pattern.test(value));
}

export function isRelatedToWatched(
  context: SourceMeetingContext,
  watched: WatchedMeeting
): boolean {
  const watchedUrl = normalizeMeetingUrl(watched.meetingUrl);
  const contextUrl = normalizeMeetingUrl(context.meetingUrl);

  if (watchedUrl && contextUrl && watchedUrl === contextUrl) {
    return true;
  }

  const watchedCode =
    extractMeetingCode(watched.title) ??
    extractMeetingCode(watched.meetingUrl ?? "") ??
    (watched.id.includes("::")
      ? watched.id.split("::")[1] ?? null
      : extractMeetingCode(watched.id));
  const contextCode =
    extractMeetingCode(context.windowTitle) ??
    extractMeetingCode(context.meetingUrl ?? "");
  if (watchedCode && contextCode && watchedCode === contextCode) {
    return true;
  }

  // Same Meet/Zoom host after leaving (e.g. meet.google.com/landing).
  if (
    watchedUrl &&
    contextUrl &&
    urlsShareMeetingHost(watchedUrl, contextUrl) &&
    (isMeetingLeaveTitle(context.windowTitle) ||
      isMeetingLeaveUrl(context.meetingUrl, watched.meetingUrl))
  ) {
    return true;
  }

  // When we are watching a URL, a *different* resolved URL is not this call.
  // A missing context URL still falls through — AppleScript often drops it.
  if (watchedUrl && watched.id === watchedUrl && contextUrl) {
    return contextUrl === watchedUrl;
  }

  // Browser watch: AppleScript often drops the tab URL. A live Meet/Zoom title
  // in the same app is still the watched call unless a different code is shown.
  if (
    watchedUrl &&
    !contextCode &&
    (isLiveMeetingTitle(context.windowTitle) ||
      isLikelyMeetingCode(context.windowTitle) ||
      isLiveMeetingUrl(context.meetingUrl) ||
      isMeetingLeaveTitle(context.windowTitle))
  ) {
    return true;
  }

  // Browser watch: AppleScript often drops the tab URL. A live Meet/Zoom title
  // in the same app is still the watched call unless a different code is shown.
  if (
    watchedUrl &&
    !contextCode &&
    (isLiveMeetingTitle(context.windowTitle) ||
      isLikelyMeetingCode(context.windowTitle) ||
      isLiveMeetingUrl(context.meetingUrl) ||
      isMeetingLeaveTitle(context.windowTitle))
  ) {
    return true;
  }

  // Title/fingerprint watch: any meeting-like or leave-like window in that app.
  if (!watchedUrl) {
    return (
      isLiveMeetingTitle(context.windowTitle) ||
      isMeetingLeaveTitle(context.windowTitle) ||
      isLikelyMeetingCode(context.windowTitle) ||
      isLiveMeetingUrl(context.meetingUrl)
    );
  }

  return false;
}

export function isLiveMeetingContext(
  context: SourceMeetingContext,
  appName: string,
  nativeMeetingApps: ReadonlySet<string>
): boolean {
  if (isMeetingLeaveTitle(context.windowTitle)) {
    return false;
  }

  if (isLiveMeetingUrl(context.meetingUrl)) {
    return true;
  }

  // A resolved non-meeting URL (home, landing, chat) is not a live call.
  if (context.meetingUrl) {
    return false;
  }

  const hasMeetingTitle = isLiveMeetingTitle(context.windowTitle);
  const hasMeetingCode = isLikelyMeetingCode(context.windowTitle);
  const isMeetingApp = nativeMeetingApps.has(appName);

  return (
    (isMeetingApp && (hasMeetingTitle || hasMeetingCode)) ||
    hasMeetingTitle ||
    hasMeetingCode
  );
}

export function evaluateWatchedPresence(
  contexts: SourceMeetingContext[],
  watched: WatchedMeeting,
  nativeMeetingApps: ReadonlySet<string>
): WatchedPresence {
  let sawLeave = false;
  let sawPresent = false;

  for (const context of contexts) {
    if (!isRelatedToWatched(context, watched)) {
      continue;
    }

    const leaveByTitle = isMeetingLeaveTitle(context.windowTitle);
    const leaveByUrl = isMeetingLeaveUrl(context.meetingUrl, watched.meetingUrl);

    if (leaveByTitle || leaveByUrl) {
      sawLeave = true;
      continue;
    }

    if (isLiveMeetingContext(context, watched.appName, nativeMeetingApps)) {
      sawPresent = true;
    }
  }

  if (sawPresent) return { kind: "present" };
  if (sawLeave) return { kind: "left_signal" };
  return { kind: "absent" };
}

/** Tracks consecutive presence misses before declaring the meeting absent. */
export class MeetingEndMissTracker {
  private misses = 0;

  constructor(private readonly threshold: number = ABSENCE_MISS_THRESHOLD) {}

  recordHit(): void {
    this.misses = 0;
  }

  /** @returns true when the absence threshold has been reached. */
  recordMiss(): boolean {
    this.misses += 1;
    return this.misses >= this.threshold;
  }

  reset(): void {
    this.misses = 0;
  }

  getMissCount(): number {
    return this.misses;
  }
}

function urlsShareMeetingHost(a: string, b: string): boolean {
  try {
    const hostA = new URL(a).hostname.replace(/^www\./, "");
    const hostB = new URL(b).hostname.replace(/^www\./, "");
    if (hostA === hostB) return true;
    if (hostA.endsWith("meet.google.com") && hostB.endsWith("meet.google.com")) {
      return true;
    }
    if (hostA.includes("zoom.us") && hostB.includes("zoom.us")) {
      return true;
    }
    if (hostA.includes("teams.microsoft.com") && hostB.includes("teams.microsoft.com")) {
      return true;
    }
    if (hostA.includes("slack.com") && hostB.includes("slack.com")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
