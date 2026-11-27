import {
  extractMeetingCode,
  normalizeMeetingUrl,
} from "./meeting-end-detection";
import {
  PRODUCT_ONLY_TITLES,
  stripMeetingTitleDecorations,
} from "./meeting-join-detection";

/**
 * Decides whether the "take notes" meeting prompt may show.
 *
 * One call can reach the prompt under many ids: the detector fingerprints
 * change whenever a browser title flips ("Meet – abc-defg-hij" vs "… - Camera
 * and microphone recording") or the URL gains query params, and the calendar
 * reminder keys by event id. So a meeting is a set of identities and two
 * prompts are the same meeting when ANY identity matches.
 *
 * Strong identities name one meeting (meeting URL, Meet code, Zoom id, Teams
 * thread, calendar event). Weak ones (detector fingerprint, app + title) can
 * be shared by different calls, so they never grow a dismissal and a
 * dismissal resting only on them is short-lived.
 *
 * Expiry: a dismissal lasts until the calendar end + 15 min when known, and
 * each sighting of the meeting on a strong id pushes it to at least 15 min
 * out, so an overrunning meeting the user is still in stays dismissed; 3 h
 * after "Not now" it lapses regardless.
 *
 * Trade-off: weak sightings never extend a dismissal, so a meeting known only
 * by app + title or a detector fingerprint (e.g. the native Zoom app, whose
 * window is always "Zoom Meeting") can prompt once more 45 min after "Not
 * now" even while the user is still in it. Extending on weak ids would let
 * one dismissal swallow every other call in that app.
 */

export interface MeetingPromptIdentityInput {
  eventId?: string | null;
  meetingUrl?: string | null;
  title?: string | null;
  sourceApp?: string | null;
  detectionId?: string | null;
}

/**
 * Which prompt path is asking. Each has its own rate-limit slot, so an
 * ignored pre-join calendar prompt doesn't hold back the join prompt; only
 * "Not now" blocks across paths.
 */
export type MeetingPromptSlot = "calendar" | "join";

export type MeetingPromptDecision =
  | { allowed: true }
  | { allowed: false; reason: "dismissed" | "rate-limited" };

export interface MeetingPromptSuppressionOptions {
  now?: () => number;
  /** Minimum gap between two prompts for the same meeting on one path. */
  rateLimitMs?: number;
  /** How long a dismissal outlives the detector's reported end. */
  endGraceMs?: number;
  /** How long a dismissal outlives the calendar event's end. */
  calendarEndGraceMs?: number;
  /** Hard cap on any dismissal. */
  dismissTtlMs?: number;
  /** Cap on a dismissal known only by weak identities. */
  weakDismissTtlMs?: number;
  /** How far a strong sighting of a dismissed meeting pushes its expiry. */
  sightingExtendMs?: number;
}

export interface MeetingPromptDismissOptions {
  /** Calendar event end (epoch ms), when the meeting matched one. */
  scheduledEndMs?: number | null;
}

export const MEETING_PROMPT_RATE_LIMIT_MS = 10 * 60 * 1000;
export const MEETING_PROMPT_END_GRACE_MS = 2 * 60 * 1000;
export const MEETING_PROMPT_CALENDAR_END_GRACE_MS = 15 * 60 * 1000;
export const MEETING_PROMPT_DISMISS_TTL_MS = 3 * 60 * 60 * 1000;
export const MEETING_PROMPT_WEAK_DISMISS_TTL_MS = 45 * 60 * 1000;
export const MEETING_PROMPT_SIGHTING_EXTEND_MS = 15 * 60 * 1000;

const BROWSER_OR_PRODUCT_SUFFIX =
  /\s*[-|–—:]\s*(google chrome|chrome|chromium|helium|arc|dia|brave|brave browser|microsoft edge|edge|safari|firefox|mozilla firefox|vivaldi|opera|zen browser|zen|google meet|meet|zoom|zoom workplace|microsoft teams|teams|webex|cisco webex)\s*$/i;

const MEET_PREFIX = /^(google\s+)?meet\s*[-|–—:]\s*/i;

/** Titles every call in an app can carry; they say nothing about which call. */
const GENERIC_TITLES = new Set([
  ...PRODUCT_ONLY_TITLES,
  "",
  "meeting",
  "current meeting",
  "zoom meeting",
  "zoom webinar",
  "teams meeting",
  "microsoft teams meeting",
  "webex meeting",
]);

const STRONG_PREFIXES = ["url:", "code:", "zoom:", "teams:", "event:"];

export function isStrongMeetingPromptIdentity(id: string): boolean {
  return STRONG_PREFIXES.some((prefix) => id.startsWith(prefix));
}

/** Title without unread counts, recording/status suffixes, browser or product names. */
export function normalizeMeetingPromptTitle(
  title: string | null | undefined
): string | null {
  if (!title) return null;
  let cleaned = stripMeetingTitleDecorations(title);
  let previous = "";
  while (previous !== cleaned) {
    previous = cleaned;
    cleaned = stripMeetingTitleDecorations(
      cleaned.replace(BROWSER_OR_PRODUCT_SUFFIX, "").replace(MEET_PREFIX, "")
    );
  }
  const value = cleaned.toLowerCase().replace(/\s+/g, " ").trim();
  return GENERIC_TITLES.has(value) ? null : value;
}

/** Stable per-meeting ids from a URL: Meet code, Zoom meeting id, Teams thread. */
function meetingUrlIdentities(url: string): string[] {
  const ids: string[] = [];
  const normalized = normalizeMeetingUrl(url);
  if (normalized) ids.push(`url:${normalized}`);

  let parsed: URL | null = null;
  try {
    parsed = new URL(url.trim());
  } catch {
    parsed = null;
  }
  if (!parsed) return ids;

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (host === "meet.google.com") {
    const code = extractMeetingCode(path.replace(/\//g, " "));
    if (code) ids.push(`code:${code}`);
  } else if (host === "zoom.us" || host.endsWith(".zoom.us")) {
    const zoomId = path.match(/\/(?:j|w|wc|s)\/(\d{9,12})(?:\/|$)/i)?.[1];
    if (zoomId) ids.push(`zoom:${zoomId}`);
  } else if (host === "teams.microsoft.com" || host === "teams.live.com") {
    const thread = path.match(/\/meetup-join\/([^/]+)/i)?.[1];
    if (thread) {
      let decoded = thread;
      try {
        decoded = decodeURIComponent(thread);
      } catch {
        decoded = thread;
      }
      ids.push(`teams:${decoded.toLowerCase()}`);
    }
  }
  return ids;
}

/** Every identity a prompt for this meeting can be recognised by. */
export function meetingPromptIdentities(
  input: MeetingPromptIdentityInput
): string[] {
  const ids = new Set<string>();

  const eventId = input.eventId?.trim();
  if (eventId) {
    if (eventId.startsWith("detected:")) {
      ids.add(`detection:${eventId.slice("detected:".length)}`);
    } else {
      ids.add(`event:${eventId}`);
    }
  }

  const detectionId = input.detectionId?.trim();
  if (detectionId) ids.add(`detection:${detectionId}`);

  const url = input.meetingUrl?.trim();
  if (url) {
    for (const id of meetingUrlIdentities(url)) ids.add(id);
  }

  const rawTitle = input.title?.trim();
  if (rawTitle) {
    const code = extractMeetingCode(rawTitle);
    if (code) ids.add(`code:${code}`);
  }

  // App + title only when nothing stronger names the meeting.
  const hasStrong = [...ids].some(isStrongMeetingPromptIdentity);
  const sourceApp = input.sourceApp?.trim().toLowerCase();
  const title = normalizeMeetingPromptTitle(rawTitle);
  if (!hasStrong && sourceApp && title) {
    ids.add(`title:${sourceApp}::${title}`);
  }

  return [...ids];
}

/** True when two prompt inputs share any identity (same meeting). */
export function isSameMeetingPrompt(
  a: MeetingPromptIdentityInput | null | undefined,
  b: MeetingPromptIdentityInput | null | undefined
): boolean {
  if (!a || !b) return false;
  const ids = new Set(meetingPromptIdentities(a));
  return meetingPromptIdentities(b).some((id) => ids.has(id));
}

/**
 * A prompt that's on screen is updated in place only for the same meeting;
 * a different meeting gets a fresh show with its own auto-hide timer.
 */
export function shouldUpdateMeetingPromptInPlace(
  onScreen: MeetingPromptIdentityInput | null,
  next: MeetingPromptIdentityInput
): boolean {
  return isSameMeetingPrompt(onScreen, next);
}

/**
 * The meetings a dismissal covers: the one the renderer named, plus the one
 * on screen when it's the same meeting. With no renderer identity (actions
 * menu), the one on screen.
 */
export function meetingPromptsToDismiss(
  fromRenderer: MeetingPromptIdentityInput | undefined,
  onScreen: MeetingPromptIdentityInput | null
): MeetingPromptIdentityInput[] {
  if (!fromRenderer) return onScreen ? [onScreen] : [];
  return isSameMeetingPrompt(fromRenderer, onScreen) && onScreen
    ? [fromRenderer, onScreen]
    : [fromRenderer];
}

/** Reads the renderer's dismiss payload; undefined unless it names a meeting. */
export function parseMeetingPromptDismissInput(
  value: unknown
): MeetingPromptIdentityInput | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const text = (key: string): string | undefined => {
    const field = record[key];
    return typeof field === "string" && field.trim()
      ? field.trim().slice(0, 2048)
      : undefined;
  };
  const input: MeetingPromptIdentityInput = {
    eventId: text("eventId"),
    title: text("title"),
    meetingUrl: text("meetingUrl"),
    sourceApp: text("sourceApp"),
    detectionId: text("detectionId"),
  };
  return meetingPromptIdentities(input).length > 0 ? input : undefined;
}

interface Dismissal {
  ids: Set<string>;
  /** When "Not now" was pressed; the 3 h cap counts from here. */
  dismissedAt: number;
  expiresAt: number;
  endedAt: number | null;
}

export class MeetingPromptSuppression {
  private readonly now: () => number;
  private readonly rateLimitMs: number;
  private readonly endGraceMs: number;
  private readonly calendarEndGraceMs: number;
  private readonly dismissTtlMs: number;
  private readonly weakDismissTtlMs: number;
  private readonly sightingExtendMs: number;
  private dismissals: Dismissal[] = [];
  private readonly lastShownAt = new Map<string, number>();

  constructor(options: MeetingPromptSuppressionOptions = {}) {
    this.now = options.now ?? Date.now;
    this.rateLimitMs = options.rateLimitMs ?? MEETING_PROMPT_RATE_LIMIT_MS;
    this.endGraceMs = options.endGraceMs ?? MEETING_PROMPT_END_GRACE_MS;
    this.calendarEndGraceMs =
      options.calendarEndGraceMs ?? MEETING_PROMPT_CALENDAR_END_GRACE_MS;
    this.dismissTtlMs = options.dismissTtlMs ?? MEETING_PROMPT_DISMISS_TTL_MS;
    this.weakDismissTtlMs =
      options.weakDismissTtlMs ?? MEETING_PROMPT_WEAK_DISMISS_TTL_MS;
    this.sightingExtendMs =
      options.sightingExtendMs ?? MEETING_PROMPT_SIGHTING_EXTEND_MS;
  }

  /**
   * Whether a prompt for this meeting may show now on this path. A sighting
   * of a dismissed meeting also counts as "still in it": an end reported
   * moments ago (flapping) is forgotten, and when it matched on a strong
   * identity its other ids join the dismissal and its expiry moves to at
   * least 15 min from now (never past 3 h after "Not now").
   */
  evaluate(
    input: MeetingPromptIdentityInput,
    slot: MeetingPromptSlot
  ): MeetingPromptDecision {
    this.prune();
    const ids = meetingPromptIdentities(input);
    if (ids.length === 0) {
      return { allowed: true };
    }

    const match = this.findDismissal(ids);
    if (match) {
      if (match.strong) {
        const { dismissal } = match;
        for (const id of ids) dismissal.ids.add(id);
        dismissal.expiresAt = Math.min(
          Math.max(dismissal.expiresAt, this.now() + this.sightingExtendMs),
          dismissal.dismissedAt + this.dismissTtlMs
        );
      }
      match.dismissal.endedAt = null;
      return { allowed: false, reason: "dismissed" };
    }

    const now = this.now();
    for (const id of ids) {
      const shownAt = this.lastShownAt.get(slotKey(slot, id));
      if (shownAt !== undefined && now - shownAt < this.rateLimitMs) {
        return { allowed: false, reason: "rate-limited" };
      }
    }
    return { allowed: true };
  }

  /**
   * Records a prompt for this meeting as shown now on this path. Returns an
   * undo for a prompt that was reserved but never shown (e.g. the detection
   * went stale).
   */
  markShown(
    input: MeetingPromptIdentityInput,
    slot: MeetingPromptSlot
  ): () => void {
    const keys = meetingPromptIdentities(input).map((id) => slotKey(slot, id));
    const now = this.now();
    const previous = new Map<string, number | undefined>();
    for (const key of keys) {
      previous.set(key, this.lastShownAt.get(key));
      this.lastShownAt.set(key, now);
    }
    return () => {
      for (const [key, shownAt] of previous) {
        if (this.lastShownAt.get(key) !== now) continue;
        if (shownAt === undefined) this.lastShownAt.delete(key);
        else this.lastShownAt.set(key, shownAt);
      }
    };
  }

  /**
   * "Not now": no prompt for this meeting, on any path, for the rest of it.
   * It lapses at the first of: the detector's end + grace, the calendar
   * event's end + grace, 45 min when only weak ids name it, 3 h.
   */
  dismiss(
    input: MeetingPromptIdentityInput,
    options: MeetingPromptDismissOptions = {}
  ): void {
    this.prune();
    const ids = meetingPromptIdentities(input);
    if (ids.length === 0) return;

    const now = this.now();
    const hasStrong = ids.some(isStrongMeetingPromptIdentity);
    let expiresAt = now + this.dismissTtlMs;
    if (!hasStrong) {
      expiresAt = Math.min(expiresAt, now + this.weakDismissTtlMs);
    }
    const scheduledEnd = options.scheduledEndMs;
    if (typeof scheduledEnd === "number" && Number.isFinite(scheduledEnd)) {
      // An overrunning meeting still gets the grace from now.
      const calendarExpiry =
        Math.max(scheduledEnd, now) + this.calendarEndGraceMs;
      expiresAt = Math.min(expiresAt, calendarExpiry);
    }

    const match = this.findDismissal(ids);
    if (match && match.strong) {
      for (const id of ids) match.dismissal.ids.add(id);
      match.dismissal.dismissedAt = now;
      match.dismissal.expiresAt = Math.max(
        match.dismissal.expiresAt,
        expiresAt
      );
      match.dismissal.endedAt = null;
      return;
    }
    this.dismissals.push({
      ids: new Set(ids),
      dismissedAt: now,
      expiresAt,
      endedAt: null,
    });
  }

  /** The detector says the meeting ended; its dismissal lapses after the grace. */
  meetingEnded(input: MeetingPromptIdentityInput): void {
    const ids = meetingPromptIdentities(input);
    if (ids.length === 0) return;
    const now = this.now();
    for (const dismissal of this.dismissals) {
      if (
        ids.some((id) => dismissal.ids.has(id)) &&
        dismissal.endedAt === null
      ) {
        dismissal.endedAt = now;
      }
    }
  }

  isDismissed(input: MeetingPromptIdentityInput): boolean {
    this.prune();
    return this.findDismissal(meetingPromptIdentities(input)) !== null;
  }

  private findDismissal(
    ids: string[]
  ): { dismissal: Dismissal; strong: boolean } | null {
    let weakMatch: Dismissal | null = null;
    for (const dismissal of this.dismissals) {
      const shared = ids.filter((id) => dismissal.ids.has(id));
      if (shared.some(isStrongMeetingPromptIdentity)) {
        return { dismissal, strong: true };
      }
      if (shared.length > 0 && !weakMatch) weakMatch = dismissal;
    }
    return weakMatch ? { dismissal: weakMatch, strong: false } : null;
  }

  private prune(): void {
    const now = this.now();
    this.dismissals = this.dismissals.filter(
      (dismissal) =>
        now < dismissal.expiresAt &&
        (dismissal.endedAt === null ||
          now - dismissal.endedAt < this.endGraceMs)
    );
    for (const [key, shownAt] of this.lastShownAt) {
      if (now - shownAt >= this.rateLimitMs) this.lastShownAt.delete(key);
    }
  }
}

function slotKey(slot: MeetingPromptSlot, id: string): string {
  return `${slot}|${id}`;
}
